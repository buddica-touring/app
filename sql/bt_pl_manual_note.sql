-- 2026-12-25 PLの手入力欄に「内訳」を書けるようにする（オーナー「たして」「内訳だね」：支出タブで手入力の内容が「内容の記録なし」になる件）
-- 金額の欄（amount）と bt_fin_set_manual は変えない（金額が正）。内訳は別の列・別の関数で、1セル分をまとめて書く。
-- 内訳＝[{"t":"内容","a":金額}, ...]（30行まで）。合計が金額と合わなくても金額は書き換えない（画面で差額を出す）。
alter table public.bt_pl_manual add column if not exists breakdown jsonb;

create or replace function public.bt_fin_set_manual_breakdown(p_key text, p_ym text, p_account text, p_items jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public','pg_temp'
as $function$
declare v_id text; v_sal boolean; v_out jsonb := '[]'::jsonb; e jsonb; v_t text; v_a bigint; r bt_pl_manual;
begin
  if p_key is null or not exists (select 1 from bt_view_keys where name='vehicle_dashboard' and key=p_key) then raise exception 'invalid view key'; end if;
  if p_ym is null or p_ym !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' or p_ym < '2026-04'
     or p_ym > to_char((now() at time zone 'Asia/Tokyo') + interval '2 years','YYYY-MM') then raise exception 'invalid ym'; end if;
  v_sal := p_account is not null and p_account ~ '^(給与手当|売上高)/[0-9A-Za-zぁ-んァ-ヶー一-鿿々〆・（）()＿_０-９Ａ-Ｚａ-ｚ-]{1,20}$';
  if p_account is null or not (v_sal or p_account = any (array['売上原価','賞与','賞与引当金繰入額','業務委託費（内部）','業務委託費（外部）','法定福利費','福利厚生費',
      '外注費','旅費交通費','調査費','通信費','交際費','会議費','減価償却費','地代家賃','水道光熱費','広告宣伝費','消耗品費','燃料費','租税公課',
      '諸会費','新聞図書費','教育研修費','整備費用','雑費'])) then raise exception 'invalid account'; end if;
  if p_items is not null and jsonb_typeof(p_items) <> 'array' then raise exception 'invalid items'; end if;
  if p_items is not null and jsonb_array_length(p_items) > 30 then raise exception 'too many items'; end if;
  for e in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) loop
    if jsonb_typeof(e) <> 'object' then raise exception 'invalid item'; end if;
    v_t := left(btrim(regexp_replace(coalesce(e->>'t',''), '[[:cntrl:]<>]', ' ', 'g')), 60);
    if coalesce(e->>'a','') !~ '^-?[0-9]{1,10}$' then v_a := null; else v_a := (e->>'a')::bigint; end if;
    if v_a is not null and (v_a > 1000000000 or v_a < -1000000000) then raise exception 'invalid amount'; end if;
    if v_t = '' and v_a is null then continue; end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('t', v_t, 'a', v_a));
  end loop;
  if jsonb_array_length(v_out) = 0 then v_out := null; end if;
  v_id := p_ym || ':' || p_account;
  insert into bt_pl_manual(id, ym, account, amount, breakdown, updated_by, updated_at)
    values (v_id, p_ym, p_account, null, v_out, '進行管理ページ', now())
  on conflict (id) do update set breakdown = excluded.breakdown, updated_by = excluded.updated_by, updated_at = now()
  returning * into r;
  return jsonb_build_object('id', r.id, 'breakdown', r.breakdown);
end $function$;
revoke all on function public.bt_fin_set_manual_breakdown(text,text,text,jsonb) from public, anon;
grant execute on function public.bt_fin_set_manual_breakdown(text,text,text,jsonb) to authenticated;

-- bt_fin_view の manual に breakdown を足す（ほかは変えない）
do $$ declare d text; begin
  d := pg_get_functiondef('public.bt_fin_view(text)'::regprocedure);
  if position('''breakdown'',m.breakdown' in d) = 0 then
    d := replace(d, '''amount'',m.amount)', '''amount'',m.amount,''breakdown'',m.breakdown)');
    execute d;
  end if;
end $$;
