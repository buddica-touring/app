-- 車両別損益タブ（procurement.html）用の閲覧関数。オーナー指示 2026-12-03。
-- 配車表と同じ数え方で、車ごと・月ごとの「売上」と「稼働日数」だけを返す（予約の明細・氏名などは返さない）。
--   売上   ＝ その月に返却した予約（キャンセル除く）の 基本料金＋オプション−割引（両方0なら price）＝配車表の車両別売上と同じ
--   稼働日数＝ その月の中で貸し出していた日（貸出日〜返却日、月の範囲で切る・同じ日は1回）＝配車表の稼働日と同じ
-- 鍵は車両ダッシュボードと同じ（bt_view_keys name='vehicle_dashboard'）。
-- 戻し方：drop function public.bt_vehicle_pl_view(text, text);
create or replace function public.bt_vehicle_pl_view(p_key text, p_from text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_from date;
begin
  if p_key is null or not exists (select 1 from bt_view_keys where name='vehicle_dashboard' and key=p_key) then
    raise exception 'invalid view key';
  end if;
  v_from := date_trunc('month', p_from::date)::date;
  return (
    with r as (
      select f.vehicle_code code, x.start_date::date sd, x.end_date::date ed,
             case when coalesce(x.base_price,0)>0 or coalesce(x.option_price,0)>0
                  then greatest(0, coalesce(x.base_price,0)+coalesce(x.option_price,0)-coalesce(x.discount,0))
                  else coalesce(x.price,0) end::numeric sales
      from bt_reservations x
      join bt_fleet f on f.reservation_id = x.id
      where coalesce(x.status,'') !~* 'cancel' and position('キャンセル' in coalesce(x.status,''))=0
        and x.end_date ~ '^\d{4}-\d{2}-\d{2}$' and x.start_date ~ '^\d{4}-\d{2}-\d{2}$'
        and x.end_date >= v_from::text
    ),
    s as (
      select code, to_char(ed,'YYYY-MM') ym, sum(sales) sales, count(*) n
      from r group by 1,2
    ),
    d as (
      select code, to_char(dd,'YYYY-MM') ym, count(distinct dd) days
      from r, generate_series(greatest(sd, v_from), ed, interval '1 day') g(dd)
      where ed >= sd
      group by 1,2
    )
    select coalesce(jsonb_agg(jsonb_build_object('code',coalesce(s.code,d.code),'ym',coalesce(s.ym,d.ym),
             'sales',coalesce(s.sales,0),'n',coalesce(s.n,0),'days',coalesce(d.days,0))), '[]'::jsonb)
    from s full join d on d.code=s.code and d.ym=s.ym
  );
end $function$;

grant execute on function public.bt_vehicle_pl_view(text, text) to anon, authenticated;
