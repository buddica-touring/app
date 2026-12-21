-- 2026-12-22 高松：洗車（出発）と返却のメーターを車両マスターの最新kmに反映＋月平均。減る数字は保存不可、桁の飛びは確認
alter table public.bt_vehicles add column if not exists odometer_date date, add column if not exists km_per_month integer;
create schema if not exists private;

create or replace function private.odo_summary(p_rows jsonb)
returns table(km integer, d date, kpm integer) language plpgsql immutable as $$
declare l record; e record; span int;
begin
  select (x->>'km')::int km, (x->>'d')::date d into l from jsonb_array_elements(p_rows) x order by (x->>'d')::date desc, (x->>'km')::int desc limit 1;
  if l.km is null then km:=null; d:=null; kpm:=null; return next; return; end if;
  select (x->>'km')::int km, (x->>'d')::date d into e from jsonb_array_elements(p_rows) x where (x->>'d')::date >= l.d - 90 order by (x->>'d')::date, (x->>'km')::int limit 1;
  if l.d - e.d < 14 then
    select (x->>'km')::int km, (x->>'d')::date d into e from jsonb_array_elements(p_rows) x where (x->>'d')::date >= l.d - 365 order by (x->>'d')::date, (x->>'km')::int limit 1;
  end if;
  span := l.d - e.d;
  km := l.km; d := l.d; kpm := case when span >= 14 and l.km > e.km then round((l.km - e.km) * 30.0 / span)::int end;
  return next;
end $$;

-- 最新の日付と月平均（current_mileage は従来どおり「増える方向・5,000km以内」の時だけ進める。5,000km超の飛びは計算からも外す）
create or replace function private.bt_odo_recalc(p_code text) returns void language plpgsql security definer set search_path = public as $$
declare s record; v_cur int;
begin
  if p_code is null then return; end if;
  select current_mileage into v_cur from bt_vehicles where code = p_code;
  select * into s from private.odo_summary((select coalesce(jsonb_agg(jsonb_build_object('km',km,'d',d)),'[]') from (
      select x.km, x.d from bt_fleet f join bt_reservations r on r.id = f.reservation_id
        cross join lateral (values (r.start_odo, coalesce((r.start_odo_at at time zone 'Asia/Tokyo')::date, case when r.start_date ~ '^\d{4}-\d{2}-\d{2}' then left(r.start_date,10)::date end)),
                                   (r.end_odo,   coalesce((r.end_odo_at   at time zone 'Asia/Tokyo')::date, case when r.end_date   ~ '^\d{4}-\d{2}-\d{2}' then left(r.end_date,10)::date end))) x(km, d)
       where f.vehicle_code = p_code and x.km > 0 and x.d is not null
      union all
      select odometer_km, coalesce(completed_date, date) from bt_vehicle_maintenance where vehicle_code = p_code and type in ('走行距離','オイル交換') and odometer_km > 0 and coalesce(completed_date, date) is not null
    ) h where coalesce(v_cur,0) = 0 or h.km <= v_cur + 5000));
  update bt_vehicles set odometer_date = s.d, km_per_month = s.kpm
   where code = p_code and (odometer_date, km_per_month) is distinct from (s.d, s.kpm);
end $$;

-- 出発（洗車）・返却どちらのメーターでも current_mileage を進める
create or replace function public._bt_sync_vehicle_mileage()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_code text; v_new int;
begin
  if new.start_odo is not distinct from old.start_odo and new.end_odo is not distinct from old.end_odo then return new; end if;
  select vehicle_code into v_code from bt_fleet where reservation_id = new.id limit 1;
  if v_code is null then return new; end if;
  v_new := greatest(coalesce(new.start_odo,0), coalesce(new.end_odo,0));
  if v_new > 0 then
    update bt_vehicles set current_mileage = v_new, updated_at = now()
     where code = v_code and (current_mileage is null or current_mileage = 0 or (v_new > current_mileage and v_new - current_mileage <= 5000));
  end if;
  perform private.bt_odo_recalc(v_code);
  return new;
end $$;
drop trigger if exists trg_bt_sync_vehicle_mileage on public.bt_reservations;
create trigger trg_bt_sync_vehicle_mileage after update of start_odo, end_odo on public.bt_reservations
  for each row execute function public._bt_sync_vehicle_mileage();

-- 減る数字は保存しない（初めて入れる値が車両の今の走行距離より小さい／返却が出発より小さい）。入れ直し（直す）は止めない
create or replace function public._bt_odo_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_code text; v_cur int;
begin
  if new.start_odo is not distinct from old.start_odo and new.end_odo is not distinct from old.end_odo then return new; end if;
  if new.end_odo is distinct from old.end_odo and new.end_odo is not null and new.start_odo is not null and new.end_odo < new.start_odo then
    raise exception '返却メーター（%km）が出発時（%km）より小さいので保存できません。数字を確かめてください', to_char(new.end_odo,'FM999,999,999'), to_char(new.start_odo,'FM999,999,999');
  end if;
  select f.vehicle_code, v.current_mileage into v_code, v_cur from bt_fleet f join bt_vehicles v on v.code = f.vehicle_code where f.reservation_id = new.id limit 1;
  if coalesce(v_cur,0) > 0 then
    if new.start_odo is distinct from old.start_odo and old.start_odo is null and new.start_odo is not null and new.start_odo < v_cur then
      raise exception 'メーター（%km）が前回（%km）より小さいので保存できません。数字を確かめてください', to_char(new.start_odo,'FM999,999,999'), to_char(v_cur,'FM999,999,999');
    end if;
    if new.end_odo is distinct from old.end_odo and old.end_odo is null and new.end_odo is not null and new.start_odo is null and new.end_odo < v_cur then
      raise exception 'メーター（%km）が前回（%km）より小さいので保存できません。数字を確かめてください', to_char(new.end_odo,'FM999,999,999'), to_char(v_cur,'FM999,999,999');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists a4_bt_odo_guard on public.bt_reservations;
create trigger a4_bt_odo_guard before update of start_odo, end_odo on public.bt_reservations
  for each row execute function public._bt_odo_guard();

-- 距離管理タブの手入力が入った時もマスターを計算し直す
create or replace function private.bt_odo_hist_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op <> 'INSERT' and old.type in ('走行距離','オイル交換') then perform private.bt_odo_recalc(old.vehicle_code); end if;
  if tg_op <> 'DELETE' and new.type in ('走行距離','オイル交換') then perform private.bt_odo_recalc(new.vehicle_code); end if;
  return null;
end $$;
drop trigger if exists trg_bt_odo_hist on public.bt_vehicle_maintenance;
create trigger trg_bt_odo_hist after insert or update or delete on public.bt_vehicle_maintenance for each row execute function private.bt_odo_hist_trg();

-- 個人ページ：前回から5,000km超の増え方は、確認（p_force=true）が無ければ保存せずに前回値を返す
create or replace function public.bt_staff_odo(p_token uuid, p_task_id text, p_value integer, p_force boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_name text; v_sur text; v_resv text; v_type text; v_cur int; v_prev int;
begin
  if not coalesce(p_force,false) and p_value is not null then
    select name into v_name from bt_staff where share_token = p_token and coalesce(active,true) = true;
    if v_name is not null then
      v_sur := split_part(v_name,' ',1);
      select t."予約番号", t."内容" into v_resv, v_type from bt_tasks t
       where t._id = p_task_id and coalesce(t.deleted,false) = false
         and (replace(coalesce(t."担当",''),' ','') = replace(v_name,' ','') or replace(coalesce(t."担当",''),' ','') = v_sur) limit 1;
      if nullif(v_resv,'') is not null then
        select v.current_mileage into v_cur from bt_fleet f join bt_vehicles v on v.code = f.vehicle_code where f.reservation_id = v_resv limit 1;
        if v_type <> '洗車' then select start_odo into v_prev from bt_reservations where id = v_resv; end if;
        v_prev := greatest(coalesce(v_cur,0), coalesce(v_prev,0));
        if v_prev > 0 and p_value - v_prev > 5000 then
          return jsonb_build_object('ok',false,'error','jump','prev',v_prev);
        end if;
      end if;
    end if;
  end if;
  begin
    return public.bt_staff_odo(p_token, p_task_id, p_value);
  exception when raise_exception then
    return jsonb_build_object('ok',false,'error',sqlerrm);
  end;
end $$;
grant execute on function public.bt_staff_odo(uuid, text, integer, boolean) to anon, authenticated;

-- 今ある記録でマスターを埋める
select private.bt_odo_recalc(code) from public.bt_vehicles;
