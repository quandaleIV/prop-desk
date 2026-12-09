# Prop Scaling Desk

Eval budget, accounts, payouts and kill switches for a prop firm scaling plan. Static site (HTML, CSS, JS) with Supabase for login and storage.

## Setup

1. Create a free project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run `supabase/schema.sql`.
3. In **Authentication → Sign In / Providers → Email**, turn **Confirm email** off.
4. In **Project Settings → API**, copy the **Project URL** and **anon public** key into `config.js`.
5. Open the site and create your account.
6. Back in **Authentication → Sign In / Providers**, turn **Allow new users to sign up** off so nobody else can make an account.

The anon key is safe to publish. Row level security means each login can only read and write its own rows.

## Deploy

Push to GitHub and enable **Settings → Pages → Deploy from branch → main / root**.

## Notion journal sync

`.github/workflows/sync-journal.yml` runs every day after the trading session (6:07pm Sydney). It reads the last 30 live trades from the Notion journal and writes their net R, wins, losses and current losing streak to `settings`.

1. Run `supabase/journal-sync.sql` in the Supabase SQL Editor.
2. Create a Notion internal integration at notion.so/profile/integrations, copy its secret, and share the Futures Trading Journal database with it (database ··· → Connections).
3. In the repo: Settings → Secrets and variables → Actions → add `NOTION_TOKEN` and `SUPABASE_SERVICE_ROLE_KEY`.
4. Actions → Sync journal → Run workflow to test it.
