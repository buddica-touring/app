-- 稼働開始日（オーナー指示 2026-12-03「これから入る車だけ・過去分はやっても意味ない」）。本番適用済み（migration bt_vehicles_op_start_date）。
alter table public.bt_vehicles add column if not exists op_start_date date;
-- bt_fin_view の vehicles に 'op_start_date' を追加（他は同じ）。
-- 戻し方：bt_fin_view から op_start_date を外して作り直し → alter table public.bt_vehicles drop column op_start_date;
