-- ============================================================================
-- Spendli Database Migration 010: Sunday Evening 60-Second Household Brief
-- Strictly additive migration (safe to run repeatedly)
-- ============================================================================

create table if not exists public.weekly_household_briefs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  week_start_date date not null,
  week_end_date date not null,
  summary_payload jsonb not null,
  is_dismissed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint weekly_household_briefs_household_week_unique
    unique (household_id, week_start_date)
);

create index if not exists idx_weekly_household_briefs_household_week
  on public.weekly_household_briefs(household_id, week_start_date desc);

alter table public.weekly_household_briefs enable row level security;

drop policy if exists "weekly_household_briefs_select_household" on public.weekly_household_briefs;
create policy "weekly_household_briefs_select_household"
  on public.weekly_household_briefs for select
  using (household_id = public.current_user_household_id());

drop policy if exists "weekly_household_briefs_insert_household" on public.weekly_household_briefs;
create policy "weekly_household_briefs_insert_household"
  on public.weekly_household_briefs for insert
  with check (household_id = public.current_user_household_id());

drop policy if exists "weekly_household_briefs_update_household" on public.weekly_household_briefs;
create policy "weekly_household_briefs_update_household"
  on public.weekly_household_briefs for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "weekly_household_briefs_delete_household" on public.weekly_household_briefs;
create policy "weekly_household_briefs_delete_household"
  on public.weekly_household_briefs for delete
  using (household_id = public.current_user_household_id());

-- Optional per-user Sunday brief display time preference (HH:MM 24h local time, default 17:00 / 5:00 PM)
alter table public.profiles
  add column if not exists sunday_brief_time text not null default '17:00';
