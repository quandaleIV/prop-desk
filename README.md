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
