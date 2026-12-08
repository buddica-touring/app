-- 戻し（追加分のみ削除）
drop function if exists public.bt_staff_notice(uuid,text[]);
drop function if exists public.bt_staff_notice_ack(uuid,text,text,boolean);
drop table if exists public.bt_lend_notice_acks;
drop table if exists public.bt_vehicle_notices;
