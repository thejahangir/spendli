# Spendli — Household Expense Tracker PWA

Spendli is a mobile-first household expense tracking Progressive Web App built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Shadcn UI**, and **Supabase (PostgreSQL + Auth + Storage)**.

## Setup Steps

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your credentials:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `GEMINI_API_KEY` (or `OPENAI_API_KEY` + `OPENAI_BASE_URL` + `OPENAI_MODEL`)

3. **Run Supabase SQL Migrations**
   In your Supabase Dashboard **SQL Editor**, run these scripts in order:
   1. `supabase/migrations/001_spendli_schema.sql`
   2. `supabase/migrations/002_storage_receipts.sql`
   3. `supabase/migrations/003_spendli_extensions.sql`
   4. `supabase/migrations/004_profile_phone.sql`
   5. `supabase/migrations/005_avatars_and_member_removal.sql`
   6. `supabase/migrations/006_market_requests.sql`

4. **Start the app**
   ```bash
   npm run dev
   ```
