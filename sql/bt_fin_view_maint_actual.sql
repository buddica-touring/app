-- 2026-12-23 追記: PL は会計タブだけを使う（オーナー「会計タブだろ？」）。maint（配車表の実績金額）は PL では使っていない（関数には残置）
-- 整備・点検・車検の重複なし（オーナー指示 2026-12-23「重複しないように 整備 点検 車検」「自動入力」「自動検知する前提で」）
-- 'acct_mx' を追加：会計（出納帳の出金・カード）のうち車検・点検の支払いを自動で見分け、月×科目×区分の合計だけ返す。
--   見分け方：科目が 車検費／点検費、または科目が 車両整備費／修理費 で 内容・メモ・摘要に「車検」「半年点検」「6ヶ月点検」「12ヶ月点検」「法定点検」「定期点検」等がある
--   PL ではこの分を整備費用に入れない（車検・点検は配車表の確定金額だけで数える＝二重にしない）
-- PL の車検・点検を実費に（オーナー指示 2026-12-23「実費で入力される仕組みにして 一旦全て削除 APPから取得できる仕組みを」）
-- bt_fin_view に 'maint' を追加：配車表のメンテ枠（bt_maintenance）の「確定金額」actual_cost を、月（start_date の月）×区分（車検／点検）で合計だけ返す。
-- 概算 cost・明細・車両・工場名は返さない。
CREATE OR REPLACE FUNCTION public.bt_fin_view(p_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if p_key is null or not exists (select 1 from bt_view_keys where name='vehicle_dashboard' and key=p_key) then
    raise exception 'invalid view key';
  end if;
  return jsonb_build_object(
    'vehicles', (select coalesce(jsonb_agg(jsonb_build_object('code',v.code,'name',v.name,'plate_no',v.plate_no,'type',v.type,'brand',v.brand,
                   'active',v.active,'status',v.status,'lease_monthly',v.lease_monthly,'insurance_annual',v.insurance_annual,
                   'shaken_cost',v.shaken_cost,'tenken_cost',v.tenken_cost,'service_from',v.service_from,'service_to',v.service_to,'op_start_date',v.op_start_date) order by v.code),'[]') from bt_vehicles v),
    'classes',  (select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'sort_order',c.sort_order) order by c.sort_order),'[]') from bt_classes c),
    'kpi',      (select coalesce(jsonb_agg(jsonb_build_object('vehicle_code',k.vehicle_code,'year_month',k.year_month,'active',k.active) order by k.year_month),'[]') from bt_vehicle_monthly_kpi k),
    'acct',     (select coalesce(jsonb_agg(jsonb_build_object('ym',x.ym,'type',x.type,'category',x.category,'amount',x.amount,'n',x.n) order by x.ym,x.type,x.category),'[]')
                   from (select to_char(a.date,'YYYY-MM') ym, a.type, a.category, sum(a.amount)::bigint amount, count(*) n
                         from bt_accounting a where a.type in ('cash_out','card_pay') and a.date is not null group by 1,2,3) x),   -- 月×種類×科目の合計だけ（明細・id・日付は返さない＝omni-review 条件1）
    'manual',   (select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'ym',m.ym,'account',m.account,'amount',m.amount) order by m.id),'[]') from bt_pl_manual m),
    'maint',    (select coalesce(jsonb_agg(jsonb_build_object('ym',y.ym,'kind',y.kind,'amount',y.amount,'n',y.n) order by y.ym,y.kind),'[]')
                   from (select left(t.start_date,7) ym,
                                case when t.label like '%車検%' then 'shaken' else 'tenken' end kind,
                                sum(t.actual_cost)::bigint amount, count(*) n
                         from bt_maintenance t
                         where coalesce(t.actual_cost,0)>0 and (t.label like '%車検%' or t.label like '%点検%')
                           and t.start_date ~ '^\d{4}-\d{2}'
                         group by 1,2) y),   -- 確定金額の月×区分の合計だけ
    'acct_mx',  (select coalesce(jsonb_agg(jsonb_build_object('ym',z.ym,'category',z.category,'kind',z.kind,'amount',z.amount,'n',z.n) order by z.ym,z.category,z.kind),'[]')
                   from (select to_char(a.date,'YYYY-MM') ym, coalesce(a.category,'') category,
                                case when a.category='車検費' or (a.category<>'点検費' and concat_ws(' ',a.pay_content,a.memo,a.description) ~ '車検') then 'shaken' else 'tenken' end kind,
                                sum(a.amount)::bigint amount, count(*) n
                         from bt_accounting a
                         where a.type in ('cash_out','card_pay') and a.date is not null
                           and (a.category in ('車検費','点検費')
                                or (a.category in ('車両整備費','修理費')
                                    and concat_ws(' ',a.pay_content,a.memo,a.description) ~ '(車検|半年点検|6ヶ月点検|6か月点検|6ケ月点検|６ヶ月点検|12ヶ月点検|12か月点検|12ケ月点検|１２ヶ月点検|法定点検|定期点検)'))
                         group by 1,2,3) z)   -- 会計の車検・点検払いの月×科目×区分の合計だけ（明細は返さない）
  );
end $function$;
