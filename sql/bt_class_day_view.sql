-- 増車候補タブ（procurement.html）用の閲覧関数。オーナー指示 2026-12-03「クラス別損益からアルゴリズムで増車すべきクラスを。実績データから」。
-- クラス×日ごとに「出せる車の台数」と「貸し出していた車の台数」を数え、月ごとに合計して返す（予約の明細・氏名は返さない）。
--   出せる車＝そのクラスの車（送迎を除く）で、その月の稼働フラグが ON（未設定は車の active）、運用期間内（service_from〜service_to）、
--             稼働開始日（op_start_date）以降、その日に配車表のメンテ枠（bt_maintenance）が無い車
--   貸し出していた車＝その日に貸出〜返却がかかる予約（キャンセル除く）が配車されている車（重複は1台）
--   満車日＝出せる車が1台以上で、貸し出していた車 ≥ 出せる車 の日
-- 戻し方：drop function public.bt_class_day_view(text, text, text);
create or replace function public.bt_class_day_view(p_key text, p_from text, p_to text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v_from date; v_to date;
begin
  if p_key is null or not exists (select 1 from bt_view_keys where name='vehicle_dashboard' and key=p_key) then
    raise exception 'invalid view key';
  end if;
  v_from := p_from::date; v_to := p_to::date;
  if v_to < v_from or v_to - v_from > 400 then raise exception 'bad range'; end if;
  return (
    with d as (select g::date dd from generate_series(v_from, v_to, interval '1 day') g),
    veh as (
      select v.code, v.type cls, v.active, v.service_from, v.service_to, v.op_start_date
      from bt_vehicles v where coalesce(v.type,'') not in ('','送迎')
    ),
    avail as (
      select d.dd, veh.cls, veh.code
      from d join veh on (veh.service_from is null or d.dd >= veh.service_from)
                     and (veh.service_to is null or d.dd <= veh.service_to)
                     and (veh.op_start_date is null or d.dd >= veh.op_start_date)
      where coalesce((select k.active from bt_vehicle_monthly_kpi k where k.vehicle_code=veh.code and k.year_month=to_char(d.dd,'YYYY-MM')), veh.active, true)
        and not exists (select 1 from bt_maintenance m where m.vehicle_code=veh.code
                          and m.start_date ~ '^\d{4}-\d{2}-\d{2}$'
                          and d.dd between m.start_date::date and coalesce(nullif(m.end_date,'')::date, m.start_date::date))
    ),
    rent as (
      select distinct d.dd, f.vehicle_code code
      from d join bt_reservations x on x.start_date ~ '^\d{4}-\d{2}-\d{2}$' and x.end_date ~ '^\d{4}-\d{2}-\d{2}$'
                                   and d.dd between x.start_date::date and x.end_date::date
      join bt_fleet f on f.reservation_id = x.id
      where coalesce(x.status,'') !~* 'cancel' and position('キャンセル' in coalesce(x.status,''))=0
    ),
    per as (
      select a.dd, a.cls, count(*) av, count(r.code) rt
      from avail a left join rent r on r.dd=a.dd and r.code=a.code
      group by 1,2
    )
    select coalesce(jsonb_agg(jsonb_build_object('cls',cls,'ym',ym,'days',days,'full',full_days,'av',av,'rt',rt,'peak',peak)), '[]'::jsonb)
    from (select cls, to_char(dd,'YYYY-MM') ym, count(*) days,
                 count(*) filter (where av>0 and rt>=av) full_days, sum(av) av, sum(rt) rt, max(av) peak
          from per group by 1,2) z
  );
end $function$;

grant execute on function public.bt_class_day_view(text, text, text) to anon, authenticated;
