-- 2026-12-26 業務委託費に、保険・外部とは別の項目を名前つきの行として足せるようにする
--（オーナー「添付の業務委託を　保険と別の項目を追加できるように」「業務委託という大テーマに　保険　や別項目　紐づける」）
-- 項目の名前と消費税の扱い＝bt_pl_items、月ごとの金額＝今までと同じ bt_pl_manual（account＝'業務委託費（項目名）'）。
-- 消した項目は deleted_at を入れ、金額は deleted_rows に控えて bt_pl_manual から外す（戻せる）。
create table if not exists public.bt_pl_items(
  id bigint generated always as identity primary key,
  name text not null,
  account text not null,
  tax text not null default 'ex' check (tax in ('ex','inc','none')),   -- ex＝消費税あり・税別で入力／inc＝消費税あり・税込で入力／none＝消費税なし
  deleted_at timestamptz,
  deleted_rows jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create unique index if not exists bt_pl_items_live on public.bt_pl_items(account) where deleted_at is null;
alter table public.bt_pl_items enable row level security;
revoke all on public.bt_pl_items from public, anon, authenticated;   -- 読み書きは下の関数だけ
drop trigger if exists trg_audit_all on public.bt_pl_items;
create trigger trg_audit_all after insert or delete or update on public.bt_pl_items for each row execute function _audit_row();

-- 追加（p_id が null）・直し。p_amounts＝{"2027-01":10000,"2027-02":null}＝書いた月だけ変える（null＝空に戻す）
create or replace function public.bt_pl_item_save(p_key text, p_id bigint, p_name text, p_tax text, p_amounts jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public','pg_temp'
as $function$
declare v_acc text; v_old bt_pl_items; r bt_pl_items; k text; v text; n bigint;
begin
  if p_key is null or not exists (select 1 from bt_view_keys where name='vehicle_dashboard' and key=p_key) then raise exception 'invalid view key'; end if;
  if p_name is null or p_name !~ '^[0-9A-Za-zぁ-んァ-ヶー一-鿿々〆・（）()＿_０-９Ａ-Ｚａ-ｚ-]{1,20}$' then raise exception 'invalid name'; end if;
  if p_name in ('内部','外部','HDM保険料分') then raise exception 'name in use'; end if;
  if p_tax is null or p_tax not in ('ex','inc','none') then raise exception 'invalid tax'; end if;
  if p_amounts is not null and jsonb_typeof(p_amounts) <> 'object' then raise exception 'invalid amounts'; end if;
  v_acc := '業務委託費（' || p_name || '）';
  if exists (select 1 from bt_pl_items where account=v_acc and deleted_at is null and id is distinct from p_id) then raise exception 'name in use'; end if;
  if p_id is null then
    if (select count(*) from bt_pl_items where deleted_at is null) >= 30 then raise exception 'too many items'; end if;
    insert into bt_pl_items(name,account,tax) values (p_name,v_acc,p_tax) returning * into r;
  else
    select * into v_old from bt_pl_items where id=p_id and deleted_at is null for update;
    if not found then raise exception 'item not found'; end if;
    update bt_pl_items set name=p_name, account=v_acc, tax=p_tax, updated_at=now() where id=p_id returning * into r;
    if v_old.account <> v_acc then
      update bt_pl_manual set id=ym||':'||v_acc, account=v_acc, updated_by='進行管理ページ', updated_at=now() where account=v_old.account;
    end if;
  end if;
  for k, v in select * from jsonb_each_text(coalesce(p_amounts,'{}'::jsonb)) loop
    if k !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' or k < '2026-04' or k > to_char((now() at time zone 'Asia/Tokyo') + interval '2 years','YYYY-MM') then raise exception 'invalid ym'; end if;
    if v is null then n := null; elsif v !~ '^-?[0-9]{1,10}$' then raise exception 'invalid amount'; else n := v::bigint; end if;
    if n > 1000000000 or n < -1000000000 then raise exception 'invalid amount'; end if;
    insert into bt_pl_manual(id, ym, account, amount, updated_by, updated_at) values (k||':'||v_acc, k, v_acc, n, '進行管理ページ', now())
    on conflict (id) do update set amount=excluded.amount, updated_by=excluded.updated_by, updated_at=now();
  end loop;
  return jsonb_build_object('id',r.id,'name',r.name,'account',r.account,'tax',r.tax);
end $function$;

create or replace function public.bt_pl_item_delete(p_key text, p_id bigint)
 returns jsonb language plpgsql security definer set search_path to 'public','pg_temp'
as $function$
declare r bt_pl_items; v_rows jsonb;
begin
  if p_key is null or not exists (select 1 from bt_view_keys where name='vehicle_dashboard' and key=p_key) then raise exception 'invalid view key'; end if;
  select * into r from bt_pl_items where id=p_id and deleted_at is null for update;
  if not found then raise exception 'item not found'; end if;
  select jsonb_agg(to_jsonb(m) order by m.ym) into v_rows from bt_pl_manual m where m.account=r.account;
  delete from bt_pl_manual where account=r.account;
  update bt_pl_items set deleted_at=now(), deleted_rows=v_rows, updated_at=now() where id=p_id;
  return jsonb_build_object('id',p_id);
end $function$;
revoke all on function public.bt_pl_item_save(text,bigint,text,text,jsonb), public.bt_pl_item_delete(text,bigint) from public, anon;
grant execute on function public.bt_pl_item_save(text,bigint,text,text,jsonb), public.bt_pl_item_delete(text,bigint) to authenticated;

-- 今ある関数：PLの入力欄・内訳で、足した項目の科目も受け付ける。読む関数に items を足す。12/26昼に内訳の関数へ足した HDM保険料分 は外す
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.bt_fin_set_manual(text,text,text,bigint)'::regprocedure);
  if position('bt_pl_items' in d) = 0 then
    n := replace(d, 'if p_account is null or not (v_sal or ', 'if p_account is null or not (v_sal or exists (select 1 from bt_pl_items i where i.account=p_account and i.deleted_at is null) or ');
    if n = d then raise exception 'set_manual not matched'; end if; execute n;
  end if;
  d := pg_get_functiondef('public.bt_fin_set_manual_breakdown(text,text,text,jsonb)'::regprocedure);
  if position('bt_pl_items' in d) = 0 then
    n := replace(d, 'if p_account is null or not (v_sal or ', 'if p_account is null or not (v_sal or exists (select 1 from bt_pl_items i where i.account=p_account and i.deleted_at is null) or ');
    if n = d then raise exception 'breakdown not matched'; end if; execute replace(n, '''業務委託費（HDM保険料分）'',', '');
  end if;
  d := pg_get_functiondef('public.bt_fin_view(text)'::regprocedure);
  if position('bt_pl_items' in d) = 0 then
    n := replace(d, '''manual'',   (select', '''items'',    (select coalesce(jsonb_agg(jsonb_build_object(''id'',i.id,''name'',i.name,''account'',i.account,''tax'',i.tax) order by i.id),''[]'') from bt_pl_items i where i.deleted_at is null),
    ''manual'',   (select');
    if n = d then raise exception 'view not matched'; end if; execute n;
  end if;
end $$;
