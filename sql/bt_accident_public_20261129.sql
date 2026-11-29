-- 2026-11-29 procurement「事故対応」タブ（ログインなしで誰でも見られる）用。設計: docs/設計_事故対応タブ_ログインなし公開_2026-11-29.md（omni-review 条件付き→条件反映）
-- ・表（bt_accident_reports / replies / cases / bt_reservations）の RLS・GRANT は変えない。anon に出すのはこの関数が返す列だけ。
-- ・予約番号・お客様名・投稿本文（title/raw_text/続報）・写真・Slack リンク・電話・メールは返さない（予約番号/電話/メール単独で公式サイトからマイページが開けるため）。
-- ・2026-10-15 点検タブ公開（sql/bt_inspection_anon_20261015.sql）と同じ線。
-- 戻し（順番）：① revoke execute on function public.bt_accident_board() from anon;（または drop function）② EF bt-accident-sync 前版を再デプロイ ③ 画面 revert。状態表は残してよい。

-- ① 取込の60秒スロットル用の状態（1行だけ）。EF（service_role）だけが読み書き。監査トリガーは付けない（毎分 audit_log が増えるため）
create table if not exists public.bt_accident_sync_state (
  id int primary key check (id = 1),
  last_try_at timestamptz not null default 'epoch',
  last_ok_at timestamptz
);
insert into public.bt_accident_sync_state (id) values (1) on conflict (id) do nothing;
alter table public.bt_accident_sync_state enable row level security;
revoke all on public.bt_accident_sync_state from anon, authenticated;

-- ② 読取専用の公開ボード
create or replace function public.bt_accident_board()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with
  rep as (
    select r.id, r.slack_ts, r.posted_at, r.occurred_on, r.plate4, r.stop_sale, r.vehicle_code, r.match_status, r.match_note, r.reservation_id, r.files,
      regexp_replace(regexp_replace(regexp_replace(coalesce(r.damage_part,''), '<tel:[^>]*>', '＊＊＊', 'g'), '[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+', '＊＊＊', 'g'), '[+＋]?[0-9０-９][0-9０-９()（）\-‐－ー− 　]{7,}[0-9０-９]', '＊＊＊', 'g') as damage_part,
      regexp_replace(regexp_replace(regexp_replace(coalesce(r.next_action,''), '<tel:[^>]*>', '＊＊＊', 'g'), '[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+', '＊＊＊', 'g'), '[+＋]?[0-9０-９][0-9０-９()（）\-‐－ー− 　]{7,}[0-9０-９]', '＊＊＊', 'g') as next_action,
      row_number() over (partition by r.reservation_id order by r.posted_at) as seq
    from public.bt_accident_reports r
    where r.deleted = false
  ),
  rpl as (
    select x.parent_ts, count(*) as n,
      sum(case when jsonb_typeof(x.files) = 'array' then jsonb_array_length(x.files) else 0 end) as photos
    from public.bt_accident_replies x
    where x.deleted = false
    group by x.parent_ts
  )
  select jsonb_build_object(
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object(
        'k', left(md5(rep.id), 12),
        'posted_at', rep.posted_at, 'occurred_on', rep.occurred_on, 'plate4', rep.plate4,
        'stop_sale', rep.stop_sale, 'vehicle_code', rep.vehicle_code,
        'match_status', rep.match_status, 'match_note', rep.match_note,
        'damage_part', nullif(rep.damage_part, ''), 'next_action', nullif(rep.next_action, ''),
        'seq', case when rep.reservation_id is null then null else rep.seq end,
        'insurance', (select b.insurance from public.bt_reservations b where b.id = rep.reservation_id),
        'photos', (case when jsonb_typeof(rep.files) = 'array' then jsonb_array_length(rep.files) else 0 end) + coalesce(rpl.photos, 0),
        'replies', coalesce(rpl.n, 0),
        'case', (select jsonb_build_object('assignee', c.assignee, 'repair_status', c.repair_status, 'insurance_status', c.insurance_status,
                   'repair_cost', c.repair_cost, 'claim_amount', c.claim_amount, 'updated_at', c.updated_at)
                 from public.bt_accident_cases c where c.id = rep.id)
      ) order by rep.posted_at desc)
      from rep left join rpl on rpl.parent_ts = rep.slack_ts), '[]'::jsonb),
    -- 事故率の分母：APP と同じ材料（キャンセル以外の予約の貸出日＋配車表の車）を渡し、数え方は APP と同じ部品で行う
    'rentals', coalesce((
      select jsonb_agg(jsonb_build_array(left(b.start_date, 10), f.vehicle_code))
      from public.bt_reservations b left join public.bt_fleet f on f.reservation_id = b.id
      where not (coalesce(b.status, '') ~* 'cancel' or position('キャンセル' in coalesce(b.status, '')) > 0)), '[]'::jsonb),
    'vehicles', coalesce((
      select jsonb_agg(jsonb_build_object('code', v.code, 'name', v.name, 'no', v.plate_no, 'type', v.type, 'active', v.active is distinct from false))
      from public.bt_vehicles v), '[]'::jsonb),
    'synced_at', (select s.last_ok_at from public.bt_accident_sync_state s where s.id = 1)
  );
$$;
revoke all on function public.bt_accident_board() from public;
grant execute on function public.bt_accident_board() to anon, authenticated;
