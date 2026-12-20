-- 2026-12-20 侵入対応 担当A（高松DB ggqugvyskyiblxiycpci に適用済み: migration tkm_close_20261220_a_staff_token_wrappers）
-- staff.html（アルバイト用・Supabaseログイン無し）が公開キーだけで呼んでいた bt_inspection_targets / bt_op_mp_flags を、
-- スタッフの入場券（p_token = bt_staff.share_token。bt_staff_view と同じ確かめ方）付きの入口に替える。
create or replace function public.bt_staff_insp_targets(p_token uuid, p_kind text, p_from date, p_to date)
returns table(k text, start_date text, start_time text, end_date text, end_time text, vehicle_code text, vehicle_name text, plate_no text, vtype text, brand text, checks jsonb, photos jsonb)
language sql stable security definer set search_path to ''
as $$
  select x.* from public.bt_inspection_targets(p_kind, p_from, p_to) x
  where exists (select 1 from public.bt_staff s where s.share_token = p_token and coalesce(s.active, true));
$$;
create or replace function public.bt_staff_mp_flags(p_token uuid)
returns table(reservation_id text, confirmed_at timestamptz, pay_status text, pay_amount integer)
language sql stable security definer set search_path to ''
as $$
  select x.* from public.bt_op_mp_flags() x
  where exists (select 1 from public.bt_staff s where s.share_token = p_token and coalesce(s.active, true));
$$;
revoke all on function public.bt_staff_insp_targets(uuid,text,date,date) from public;
revoke all on function public.bt_staff_mp_flags(uuid) from public;
grant execute on function public.bt_staff_insp_targets(uuid,text,date,date) to anon, authenticated, service_role;
grant execute on function public.bt_staff_mp_flags(uuid) to anon, authenticated, service_role;

-- マージ・配信後（staff.html の新しい版がログに出て、公開キーだけの bt_inspection_targets / bt_op_mp_flags が0件になってから）コーディネーター判断で:
-- revoke execute on function public.bt_inspection_targets(text,date,date) from public, anon;
-- revoke execute on function public.bt_op_mp_flags() from public, anon;
-- （authenticated は APP 本体 app.js / inspection.html / procurement.html が使うので残す）
-- 戻し: grant execute on function public.bt_inspection_targets(text,date,date) to anon; grant execute on function public.bt_op_mp_flags() to anon;
