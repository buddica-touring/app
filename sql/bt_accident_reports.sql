-- 高松 事故データ（Slack C0BFP9UBLJY の「事故」投稿を EF bt-accident-sync が記録）
-- 設計メモ: docs/設計_事故データ自動蓄積_2026-11-28.md ／ omni-review 2026-11-28 条件付き（B6-B8・C9 を反映）
-- 書くのは EF（service_role）だけ。APP（ログイン済み）は読むだけ。anon は読めない・書けない。
-- 車種・お客様名・補償は持たない（表示時に bt_vehicles / bt_reservations から引く）。外部キーは張らない。
begin;

create table if not exists public.bt_accident_reports (
  id              text primary key,              -- channel_id || ':' || slack_ts（audit_log の row_id）
  channel_id      text not null,
  slack_ts        text not null,
  source          text not null,                 -- app_sync（タブを開いた時）／backfill（過去分を1回）
  posted_at       timestamptz not null,
  poster_id       text,
  title           text,
  booking_raw     text,                          -- スタッフが書いた予約番号（原文）
  plate4          text,                          -- スタッフが書いたナンバー下4桁
  occurred_on     date,                          -- 読めなければ null（推測日は入れない）
  occurred_raw    text,
  damage_part     text,
  stop_sale       text,                          -- する／しない／null（記録だけ。売り止め・ブロックは人が行う）
  next_action     text,
  reservation_id  text,                          -- 解決後の bt_reservations.id（照合できなければ null）
  vehicle_code    text,                          -- ナンバー→bt_vehicles.code（取込時に確定）
  match_status    text,                          -- 取込時の判定：一致／推定／食い違い／不明
  match_note      text,
  files           jsonb not null default '[]'::jsonb,  -- [{id,name,mimetype}]（写真は Slack に置いたまま）
  permalink       text,
  edited_ts       text,
  latest_reply    text,
  raw_text        text,
  deleted         boolean not null default false,      -- 墓標（Slack から消えた投稿）
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (channel_id, slack_ts)
);
create index if not exists bt_accident_reports_posted_idx on public.bt_accident_reports (posted_at desc);
create index if not exists bt_accident_reports_resv_idx on public.bt_accident_reports (reservation_id);

-- 続報（スレッド返信）：1返信＝1行・原文のみ
create table if not exists public.bt_accident_replies (
  id              text primary key,              -- channel_id || ':' || slack_ts
  channel_id      text not null,
  slack_ts        text not null,
  parent_ts       text not null,                 -- bt_accident_reports.slack_ts
  posted_at       timestamptz not null,
  poster_id       text,
  text_raw        text,
  files           jsonb not null default '[]'::jsonb,
  edited_ts       text,
  deleted         boolean not null default false,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (channel_id, slack_ts)
);
create index if not exists bt_accident_replies_parent_idx on public.bt_accident_replies (channel_id, parent_ts);

-- 権限（public の既定権限が anon/authenticated に全権を付けるため明示的に外す）
alter table public.bt_accident_reports enable row level security;
alter table public.bt_accident_replies enable row level security;
revoke all on public.bt_accident_reports from anon, authenticated;
revoke all on public.bt_accident_replies from anon, authenticated;
grant select on public.bt_accident_reports to authenticated;
grant select on public.bt_accident_replies to authenticated;
drop policy if exists staff_read on public.bt_accident_reports;
drop policy if exists staff_read on public.bt_accident_replies;
create policy staff_read on public.bt_accident_reports for select to authenticated using (true);
create policy staff_read on public.bt_accident_replies for select to authenticated using (true);

-- 変更履歴（bt_fleet・bt_maintenance と同じ）
drop trigger if exists trg_audit_all on public.bt_accident_reports;
drop trigger if exists trg_audit_all on public.bt_accident_replies;
create trigger trg_audit_all after insert or delete or update on public.bt_accident_reports for each row execute function _audit_row();
create trigger trg_audit_all after insert or delete or update on public.bt_accident_replies for each row execute function _audit_row();

commit;

-- 戻し方（rollback）：
--  ① APP の「事故」タブを外す（前のコミットへ戻す）② EF bt-accident-sync を止める（関数を削除 or 呼ばれなくなる）
--  ③ 表は溜めた記録なので drop しない。どうしても消す時だけ（オーナー指示）：
--     drop table public.bt_accident_cases;（先に。FK があるため） drop table public.bt_accident_replies; drop table public.bt_accident_reports;
