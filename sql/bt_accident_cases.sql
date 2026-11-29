-- 高松 事故の「案件」管理（2026-11-29 オーナー指示「対応カードを案件として捉え、担当者が修理や保険対応完了までのステータスを追えるようにする」）
-- 設計メモ: docs/設計_事故データ自動蓄積_2026-11-28.md §10
-- 人が書く表。Slack 取込（EF bt-accident-sync）はこの表に一切書かない＝人の入力を機械が上書きしない（LEDGER-ONE §3.2）。
-- APP（ログイン済みスタッフ）は 担当者・修理・保険/請求・修理費 の4項目だけを、1回の操作で1項目ずつ書く。削除なし。
-- 修理費は APP に直接入力（2026-11-29 オーナー「修理費はAPPに直接入力だ」）。Slack からは読まない。
begin;

create table if not exists public.bt_accident_cases (
  id                text primary key references public.bt_accident_reports(id),  -- 事故記録と1対1（channel:ts）
  assignee          text,                                                       -- 担当者（bt_staff.name）
  repair_status     text not null default '未着手'
                    check (repair_status in ('未着手','見積中','修理中','修理完了','修理しない')),
  insurance_status  text not null default '未確認'
                    check (insurance_status in ('未確認','不要','対応中','完了')),
  repair_cost       integer check (repair_cost is null or (repair_cost >= 0 and repair_cost < 100000000)),  -- 修理費（円・必須・APP で担当者が入力）＝支出
  claim_amount      integer check (claim_amount is null or (claim_amount >= 0 and claim_amount < 100000000)), -- 補償請求（円・お客様への請求額）＝収入（2026-11-29 追加・sql/bt_accident_cases_claim.sql）
  updated_by        text,                                                       -- 最後に変えた人（ログインのメール。トリガーで入れる）
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- 更新者・更新時刻はトリガーで入れる（APP から送られた値は使わない）
create or replace function public._bt_accident_cases_stamp() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(nullif(current_setting('request.jwt.claims', true), '')::json->>'email', 'system');
  if tg_op = 'UPDATE' then new.id := old.id; new.created_at := old.created_at; end if;
  return new;
end $$;
drop trigger if exists trg_stamp on public.bt_accident_cases;
create trigger trg_stamp before insert or update on public.bt_accident_cases for each row execute function public._bt_accident_cases_stamp();

-- 権限：anon は不可。authenticated は 読む＋5項目だけ（再実行しても claim_amount の権限が消えないよう、ここに含める） insert/update（削除なし）
alter table public.bt_accident_cases enable row level security;
revoke all on public.bt_accident_cases from anon, authenticated;
grant select on public.bt_accident_cases to authenticated;
grant insert (id, assignee, repair_status, insurance_status, repair_cost, claim_amount) on public.bt_accident_cases to authenticated;
grant update (assignee, repair_status, insurance_status, repair_cost, claim_amount) on public.bt_accident_cases to authenticated;
drop policy if exists staff_read on public.bt_accident_cases;
drop policy if exists staff_insert on public.bt_accident_cases;
drop policy if exists staff_update on public.bt_accident_cases;
create policy staff_read   on public.bt_accident_cases for select to authenticated using (true);
create policy staff_insert on public.bt_accident_cases for insert to authenticated with check (true);
create policy staff_update on public.bt_accident_cases for update to authenticated using (true) with check (true);

-- 変更履歴（誰がいつ どの状態にしたか）
drop trigger if exists trg_audit_all on public.bt_accident_cases;
create trigger trg_audit_all after insert or delete or update on public.bt_accident_cases for each row execute function _audit_row();

commit;

-- 戻し方（rollback）：APP を前のコミットへ戻せば書かれなくなる。表は人の記録なので残す。消す時だけ（オーナー指示）：
--   drop table public.bt_accident_cases; drop function public._bt_accident_cases_stamp();
