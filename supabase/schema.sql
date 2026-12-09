-- Prop Scaling Desk: run this once in Supabase → SQL Editor.

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  firm text,
  cost numeric not null default 0,
  purchased date not null default current_date,
  status text not null default 'eval' check (status in ('eval','funded','failed','lost','closed')),
  passed boolean not null default false,
  passed_on date,
  ended_on date,
  created_at timestamptz not null default now()
);

create table if not exists public.ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null default current_date,
  kind text not null check (kind in ('reset','tool','payout','other')),
  label text not null,
  amount numeric not null default 0,
  account_id uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  eval_budget numeric not null default 230,
  tools_budget numeric not null default 100,
  eval_price numeric not null default 55.94,
  ceiling numeric not null default 1425,
  rolling30_r numeric
);

alter table public.accounts enable row level security;
alter table public.ledger   enable row level security;
alter table public.settings enable row level security;

create policy "own accounts" on public.accounts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own ledger"   on public.ledger   for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own settings" on public.settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());
