-- 高松 事故の案件：補償請求（収入）を追加（2026-11-29 オーナー「補償請求欄も追加。ユーザー別＝案件別にこれは収入になる。サマリで表示し支出と比較するように」）
-- 追加のみ。APP の案件バーで担当者が直接入力（1回の操作で1項目）。修理費（支出）と並べて収支をサマリに出す。
begin;
alter table public.bt_accident_cases add column if not exists claim_amount integer
  check (claim_amount is null or (claim_amount >= 0 and claim_amount < 100000000));  -- 補償請求（円・お客様への請求＝収入）
grant insert (claim_amount) on public.bt_accident_cases to authenticated;
grant update (claim_amount) on public.bt_accident_cases to authenticated;
commit;
-- 戻し方：APP を前のコミットへ戻せば使われない。列は残す。消す時だけ（オーナー指示）：
--   alter table public.bt_accident_cases drop column claim_amount;
