-- 2026-12-08 高松：車両に紐づく「貸出時説明必須」注意事項＋貸出単位のチェック記録（追加のみ・既存表/関数は触らない）
-- 戻し：2026-12-08_bt_vehicle_notice_rollback.sql
begin;

create table if not exists public.bt_vehicle_notices(
  code text primary key,               -- bt_vehicles.code（車両の内部キー）
  plate_no text,
  title text not null,                 -- 見出し（常時表示）
  sections jsonb not null default '[]'::jsonb,   -- 詳細（トグル内）
  checks jsonb not null default '[]'::jsonb,     -- [{kind,label}] 貸出単位で記録する項目
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bt_lend_notice_acks(
  reservation_id text not null,        -- 貸出単位＝予約
  kind text not null,                  -- bt_vehicle_notices.checks[].kind
  vehicle_code text not null,          -- チェック時点の割当車両
  checked boolean not null default false,
  by_name text,
  at timestamptz not null default now(),
  primary key(reservation_id, kind)
);

alter table public.bt_vehicle_notices enable row level security;
alter table public.bt_lend_notice_acks enable row level security;
drop policy if exists authenticated_full_access on public.bt_vehicle_notices;
create policy authenticated_full_access on public.bt_vehicle_notices for all to authenticated using (true) with check (true);
drop policy if exists authenticated_full_access on public.bt_lend_notice_acks;
create policy authenticated_full_access on public.bt_lend_notice_acks for all to authenticated using (true) with check (true);

revoke all on public.bt_vehicle_notices, public.bt_lend_notice_acks from anon;  -- omni-review条件：anonは表に直接触れない（RPC経由のみ）

drop trigger if exists trg_audit_all on public.bt_vehicle_notices;
create trigger trg_audit_all after insert or delete or update on public.bt_vehicle_notices for each row execute function public._audit_row();
drop trigger if exists trg_audit_all on public.bt_lend_notice_acks;
create trigger trg_audit_all after insert or delete or update on public.bt_lend_notice_acks for each row execute function public._audit_row();

-- スタッフ個人ページ用（トークン認証）。タスクIDから割当車両（bt_tasks.assigned_vehicle＝APP画面と同じ値）を引き、注意事項対象の貸出系タスクだけ返す
create or replace function public.bt_staff_notice(p_token uuid, p_task_ids text[])
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v_name text; v_out jsonb;
begin
  select name into v_name from bt_staff where share_token=p_token and coalesce(active,true)=true;
  if v_name is null then return jsonb_build_object('ok',false,'error','invalid_token'); end if;
  if p_task_ids is null or cardinality(p_task_ids)=0 or cardinality(p_task_ids)>300 then
    return jsonb_build_object('ok',true,'tasks','{}'::jsonb);
  end if;
  select coalesce(jsonb_object_agg(t._id, jsonb_build_object(
      'resv', t."予約番号", 'code', n.code, 'title', n.title, 'sections', n.sections, 'checks', n.checks,
      'acks', coalesce((select jsonb_object_agg(a.kind, jsonb_build_object('by',a.by_name,'at',a.at))
                          from bt_lend_notice_acks a
                         where a.reservation_id=t."予約番号" and a.vehicle_code=n.code and a.checked), '{}'::jsonb)
    )), '{}'::jsonb) into v_out
    from bt_tasks t join bt_vehicle_notices n on n.code=t.assigned_vehicle and n.active
   where t._id = any(p_task_ids) and coalesce(t.deleted,false)=false
     and t."内容" in ('DEL','PU','PUB','来店','PUB来店','貸出','出発受付')
     and nullif(t."予約番号",'') is not null;
  return jsonb_build_object('ok',true,'tasks',v_out);
end $f$;

-- チェックを1件だけ書く（予約×項目）。対象は注意事項のある車両の貸出系タスクのみ
create or replace function public.bt_staff_notice_ack(p_token uuid, p_task_id text, p_kind text, p_on boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v_name text; v_resv text; v_code text; v_ok boolean;
begin
  select name into v_name from bt_staff where share_token=p_token and coalesce(active,true)=true;
  if v_name is null then return jsonb_build_object('ok',false,'error','invalid_token'); end if;
  select t."予約番号", n.code into v_resv, v_code
    from bt_tasks t join bt_vehicle_notices n on n.code=t.assigned_vehicle and n.active
   where t._id=p_task_id and coalesce(t.deleted,false)=false
     and t."内容" in ('DEL','PU','PUB','来店','PUB来店','貸出','出発受付') limit 1;
  if v_resv is null or v_resv='' then return jsonb_build_object('ok',false,'error','no_notice'); end if;
  select exists(select 1 from bt_vehicle_notices n, jsonb_array_elements(n.checks) c where n.code=v_code and c->>'kind'=p_kind) into v_ok;
  if not v_ok then return jsonb_build_object('ok',false,'error','bad_kind'); end if;
  insert into bt_lend_notice_acks(reservation_id,kind,vehicle_code,checked,by_name,at)
    values(v_resv,p_kind,v_code,coalesce(p_on,false),v_name,now())
  on conflict(reservation_id,kind) do update set vehicle_code=excluded.vehicle_code, checked=excluded.checked, by_name=excluded.by_name, at=excluded.at;
  return jsonb_build_object('ok',true,'resv',v_resv,'kind',p_kind,'on',coalesce(p_on,false),'by',v_name);
end $f$;

revoke all on function public.bt_staff_notice(uuid,text[]) from public;
revoke all on function public.bt_staff_notice_ack(uuid,text,text,boolean) from public;
grant execute on function public.bt_staff_notice(uuid,text[]) to anon, authenticated;
grant execute on function public.bt_staff_notice_ack(uuid,text,text,boolean) to anon, authenticated;

-- タンク3799（P0000058385）の注意事項（オーナー指示文のまま。機器の接続方式・対応端末は未確認のため書かない）
insert into public.bt_vehicle_notices(code,plate_no,title,sections,checks) values(
 'P0000058385','3799',
 '⚠️ 貸出時説明必須｜既設ナビ使用不可・スマホ接続ナビをご案内',
 $j$[
  {"h":"経緯","text":"既設ナビに現在地がずれる不具合があるため、ミラーリング用ディスプレイを追加設置済み。\n既設ナビは操作できる状態で残っているが、道案内には使用不可。"},
  {"h":"貸出時の対応","items":["既設ナビは道案内に使えないことを説明する。","追加ディスプレイへお客様のスマートフォンを接続して使用することを案内する。","接続方法を案内し、ナビ表示を確認してから引き渡す。","スマートフォンがない、接続できないなどの場合は、そのまま貸し出さず社員へ相談する。"]},
  {"h":"お客様への説明例","text":"「こちらのお車は、元から付いているナビに現在地がずれる不具合があるため、道案内にはご利用いただけません。代わりに、こちらのディスプレイへお客様のスマートフォンを接続してナビをご利用いただく形です。接続方法をご案内いたします。」"}
 ]$j$::jsonb,
 $j$[{"kind":"explained","label":"お客様へ説明済み"},{"kind":"phone_checked","label":"スマートフォン接続・ナビ表示確認済み"}]$j$::jsonb
) on conflict(code) do nothing;

commit;
