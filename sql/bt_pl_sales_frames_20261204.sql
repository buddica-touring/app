-- PL の売上高に追加枠（オーナー 12/04「OTA手数料などに関連しない 他の数字とも関連しない 売上高の追加」「高松も同じに」）：枠科目に「売上高/<枠名>」を足す（給与手当の枠と同じ文字制限・30枠まで・科目ごとに数える）
-- 親の「売上高」は手入力不可のまま。権限・引数・戻り値は変えない。戻し方：sql/bt_pl_sales_frames_20261204_rollback.sql＋画面（bt-fin.js）を同時に戻す
begin;
CREATE OR REPLACE FUNCTION public.bt_fin_set_manual(p_key text, p_ym text, p_account text, p_amount bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_id text; r bt_pl_manual; v_sal boolean;
begin
  if p_key is null or not exists (select 1 from bt_view_keys where name='vehicle_dashboard' and key=p_key) then
    raise exception 'invalid view key';
  end if;
  if p_ym is null or p_ym !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' or p_ym < '2026-04'
     or p_ym > to_char((now() at time zone 'Asia/Tokyo') + interval '2 years','YYYY-MM') then raise exception 'invalid ym'; end if;
  -- 枠名は使える文字だけ（かな・カナ・漢字・英数字・全角英数・ー・（）()_＿-）1〜20文字＝記号・空白・見えない文字は不可（omni-review 条件①）
  v_sal := p_account is not null and p_account ~ '^(給与手当|売上高)/[0-9A-Za-zぁ-んァ-ヶー一-鿿々〆・（）()＿_０-９Ａ-Ｚａ-ｚ-]{1,20}$';
  if p_account is null or not (v_sal or p_account = any (array['売上原価','賞与','賞与引当金繰入額','業務委託費（内部）','業務委託費（外部）','法定福利費','福利厚生費',
      '外注費','旅費交通費','調査費','通信費','交際費','会議費','減価償却費','地代家賃','水道光熱費','広告宣伝費','消耗品費','燃料費','租税公課',
      '諸会費','新聞図書費','教育研修費','整備費用','雑費'])) then raise exception 'invalid account'; end if;
  if v_sal and not exists (select 1 from bt_pl_manual where account = p_account)
     and (select count(distinct account) from bt_pl_manual where account like split_part(p_account,'/',1)||'/%') >= 30 then raise exception 'too many salary rows'; end if;
  if p_amount is not null and (p_amount > 1000000000 or p_amount < -1000000000) then raise exception 'invalid amount'; end if;
  v_id := p_ym || ':' || p_account;
  insert into bt_pl_manual(id, ym, account, amount, updated_by, updated_at)
    values (v_id, p_ym, p_account, p_amount, '進行管理ページ', now())
  on conflict (id) do update set amount = excluded.amount, updated_by = excluded.updated_by, updated_at = now()
  returning * into r;
  return jsonb_build_object('id', r.id, 'amount', r.amount);
end $function$;
commit;
