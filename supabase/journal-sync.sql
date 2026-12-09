-- Adds the columns the hourly Notion journal sync writes to.
alter table public.settings
  add column if not exists journal_trades int,
  add column if not exists journal_wins int,
  add column if not exists journal_losses int,
  add column if not exists journal_streak int,
  add column if not exists journal_synced_at timestamptz;
