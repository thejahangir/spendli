-- ============================================================================
-- Spendli Database Migration 008: Six Intelligent Household Money-Saving Features
-- Additive migration (safe to run repeatedly)
-- ============================================================================

-- 1. recurring_subscriptions (Silent Subscription & Repeat Charge Detector)
create table if not exists public.recurring_subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  amount numeric(12, 2) not null check (amount >= 0),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'yearly')),
  next_due_date date not null,
  status text not null default 'active' check (status in ('active', 'cancelled', 'ignored')),
  detected_automatically boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_recurring_subscriptions_household_due
  on public.recurring_subscriptions(household_id, status, next_due_date);

-- 2. pantry_cycles (Kitchen Pantry & Refill Predictor)
create table if not exists public.pantry_cycles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  item_name text not null check (char_length(trim(item_name)) > 0),
  average_days_between_orders integer not null default 30 check (average_days_between_orders > 0),
  last_bought_date date not null,
  next_expected_date date not null,
  default_quantity text not null default '1 Pack',
  created_at timestamptz not null default now()
);

create unique index if not exists idx_pantry_cycles_household_item_unique
  on public.pantry_cycles(household_id, lower(item_name));

create index if not exists idx_pantry_cycles_next_expected
  on public.pantry_cycles(household_id, next_expected_date);

-- 3. goal_jars (Festival, School & Occasion Sinking Funds)
create table if not exists public.goal_jars (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  icon text not null default 'target',
  target_amount numeric(12, 2) not null check (target_amount > 0),
  saved_amount numeric(12, 2) not null default 0 check (saved_amount >= 0),
  target_date date not null,
  is_family_treat_jar boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_goal_jars_household_date
  on public.goal_jars(household_id, target_date);

-- 4. price_book_entries (Smart Price Book: Best Store & Rate Memory)
create table if not exists public.price_book_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  item_name text not null check (char_length(trim(item_name)) > 0),
  unit_label text not null default '1 Pack',
  unit_price numeric(12, 2) not null check (unit_price > 0),
  store_or_note text,
  recorded_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists idx_price_book_household_item
  on public.price_book_entries(household_id, item_name, recorded_date desc);

-- 5. Enable Row-Level Security (RLS) scoped strictly to household_id
alter table public.recurring_subscriptions enable row level security;
alter table public.pantry_cycles enable row level security;
alter table public.goal_jars enable row level security;
alter table public.price_book_entries enable row level security;

-- recurring_subscriptions policies
drop policy if exists "recurring_subscriptions_select_household" on public.recurring_subscriptions;
create policy "recurring_subscriptions_select_household"
  on public.recurring_subscriptions for select
  using (household_id = public.current_user_household_id());

drop policy if exists "recurring_subscriptions_insert_household" on public.recurring_subscriptions;
create policy "recurring_subscriptions_insert_household"
  on public.recurring_subscriptions for insert
  with check (household_id = public.current_user_household_id());

drop policy if exists "recurring_subscriptions_update_household" on public.recurring_subscriptions;
create policy "recurring_subscriptions_update_household"
  on public.recurring_subscriptions for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "recurring_subscriptions_delete_household" on public.recurring_subscriptions;
create policy "recurring_subscriptions_delete_household"
  on public.recurring_subscriptions for delete
  using (household_id = public.current_user_household_id());

-- pantry_cycles policies
drop policy if exists "pantry_cycles_select_household" on public.pantry_cycles;
create policy "pantry_cycles_select_household"
  on public.pantry_cycles for select
  using (household_id = public.current_user_household_id());

drop policy if exists "pantry_cycles_insert_household" on public.pantry_cycles;
create policy "pantry_cycles_insert_household"
  on public.pantry_cycles for insert
  with check (household_id = public.current_user_household_id());

drop policy if exists "pantry_cycles_update_household" on public.pantry_cycles;
create policy "pantry_cycles_update_household"
  on public.pantry_cycles for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "pantry_cycles_delete_household" on public.pantry_cycles;
create policy "pantry_cycles_delete_household"
  on public.pantry_cycles for delete
  using (household_id = public.current_user_household_id());

-- goal_jars policies
drop policy if exists "goal_jars_select_household" on public.goal_jars;
create policy "goal_jars_select_household"
  on public.goal_jars for select
  using (household_id = public.current_user_household_id());

drop policy if exists "goal_jars_insert_household" on public.goal_jars;
create policy "goal_jars_insert_household"
  on public.goal_jars for insert
  with check (household_id = public.current_user_household_id());

drop policy if exists "goal_jars_update_household" on public.goal_jars;
create policy "goal_jars_update_household"
  on public.goal_jars for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "goal_jars_delete_household" on public.goal_jars;
create policy "goal_jars_delete_household"
  on public.goal_jars for delete
  using (household_id = public.current_user_household_id());

-- price_book_entries policies
drop policy if exists "price_book_entries_select_household" on public.price_book_entries;
create policy "price_book_entries_select_household"
  on public.price_book_entries for select
  using (household_id = public.current_user_household_id());

drop policy if exists "price_book_entries_insert_household" on public.price_book_entries;
create policy "price_book_entries_insert_household"
  on public.price_book_entries for insert
  with check (household_id = public.current_user_household_id());

drop policy if exists "price_book_entries_update_household" on public.price_book_entries;
create policy "price_book_entries_update_household"
  on public.price_book_entries for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "price_book_entries_delete_household" on public.price_book_entries;
create policy "price_book_entries_delete_household"
  on public.price_book_entries for delete
  using (household_id = public.current_user_household_id());
