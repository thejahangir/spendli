-- ============================================================================
-- Spendli Database Migration 001: Core Tables, Triggers, Functions & RLS
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Households Table
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  invite_code text not null unique check (char_length(invite_code) = 6),
  monthly_budget_limit numeric(12, 2) not null default 30000 check (monthly_budget_limit >= 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 2. Profiles Table (1-to-1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  avatar_url text,
  household_id uuid references public.households(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 3. Budget Jars (Digital Envelope Categories)
create table if not exists public.budget_jars (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  icon text not null default 'shopping-basket',
  monthly_limit numeric(12, 2) not null default 5000 check (monthly_limit >= 0),
  created_at timestamptz not null default now()
);

-- 4. Expenses Table
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  jar_id uuid references public.budget_jars(id) on delete set null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  category text not null,
  note text,
  receipt_url text,
  expense_date date not null default current_date,
  is_recurring boolean not null default false,
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);

-- 5. AI Month-Ahead Suggestions Checklist
create table if not exists public.ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  jar_id uuid references public.budget_jars(id) on delete set null,
  title text not null check (char_length(trim(title)) > 0),
  predicted_amount numeric(12, 2) not null default 0 check (predicted_amount >= 0),
  category text not null,
  expected_date date not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'dismissed')),
  created_at timestamptz not null default now()
);

-- Helpful Indexes
create index if not exists idx_profiles_household on public.profiles(household_id);
create index if not exists idx_budget_jars_household on public.budget_jars(household_id);
create index if not exists idx_expenses_household_date on public.expenses(household_id, expense_date desc);
create index if not exists idx_expenses_jar on public.expenses(jar_id);
create index if not exists idx_expenses_user on public.expenses(user_id);
create index if not exists idx_ai_suggestions_household_status on public.ai_suggestions(household_id, status, expected_date);

-- ============================================================================
-- Helper Functions & Triggers
-- ============================================================================

-- Safe lookup of the current user's household_id without RLS recursion
create or replace function public.current_user_household_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select household_id
  from public.profiles
  where id = auth.uid()
  limit 1;
$$;

-- Automatically create a profile row whenever a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  derived_name text;
begin
  derived_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Family Member'
  );

  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    derived_name,
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Generate a readable, unique 6-character invite code (excludes 0, O, 1, I, L)
create or replace function public.generate_invite_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  candidate text;
  i integer;
begin
  loop
    candidate := '';
    for i in 1..6 loop
      candidate := candidate || substr(chars, floor(random() * length(chars) + 1)::int, 1);
    end loop;

    exit when not exists (
      select 1 from public.households where invite_code = candidate
    );
  end loop;

  return candidate;
end;
$$;

-- Create a new family home, link the creator's profile, and seed default Budget Jars
create or replace function public.create_household_with_defaults(
  household_name text,
  budget_limit numeric default 35000
)
returns public.households
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  new_household public.households;
  clean_name text := trim(coalesce(household_name, ''));
begin
  if uid is null then
    raise exception 'Please sign in first.';
  end if;

  if char_length(clean_name) = 0 then
    raise exception 'Please enter a family home name.';
  end if;

  -- Ensure profile exists even if user predated trigger
  insert into public.profiles (id, full_name)
  values (uid, 'Family Member')
  on conflict (id) do nothing;

  insert into public.households (name, invite_code, monthly_budget_limit, created_by)
  values (clean_name, public.generate_invite_code(), greatest(coalesce(budget_limit, 35000), 0), uid)
  returning * into new_household;

  update public.profiles
  set household_id = new_household.id
  where id = uid;

  insert into public.budget_jars (household_id, name, icon, monthly_limit)
  values
    (new_household.id, 'Groceries', 'shopping-basket', round(new_household.monthly_budget_limit * 0.25, 0)),
    (new_household.id, 'Bills', 'receipt', round(new_household.monthly_budget_limit * 0.12, 0)),
    (new_household.id, 'Rent', 'home', round(new_household.monthly_budget_limit * 0.25, 0)),
    (new_household.id, 'School Fees', 'graduation-cap', round(new_household.monthly_budget_limit * 0.12, 0)),
    (new_household.id, 'Maid', 'sparkles', round(new_household.monthly_budget_limit * 0.10, 0)),
    (new_household.id, 'Medical', 'heart-pulse', round(new_household.monthly_budget_limit * 0.08, 0)),
    (new_household.id, 'Personal Allowance', 'wallet', round(new_household.monthly_budget_limit * 0.05, 0)),
    (new_household.id, 'Others', 'gift', round(new_household.monthly_budget_limit * 0.03, 0));

  return new_household;
end;
$$;

-- Join an existing family home securely using its 6-character invite code
create or replace function public.join_household_by_code(code text)
returns public.households
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  clean_code text := upper(trim(coalesce(code, '')));
  target_household public.households;
begin
  if uid is null then
    raise exception 'Please sign in first.';
  end if;

  if char_length(clean_code) <> 6 then
    raise exception 'Invite code must be 6 characters.';
  end if;

  select * into target_household
  from public.households
  where invite_code = clean_code
  limit 1;

  if target_household.id is null then
    raise exception 'No family home found with code %.', clean_code;
  end if;

  insert into public.profiles (id, full_name)
  values (uid, 'Family Member')
  on conflict (id) do nothing;

  update public.profiles
  set household_id = target_household.id
  where id = uid;

  return target_household;
end;
$$;

-- ============================================================================
-- Row-Level Security (RLS) Policies
-- ============================================================================

alter table public.households enable row level security;
alter table public.profiles enable row level security;
alter table public.budget_jars enable row level security;
alter table public.expenses enable row level security;
alter table public.ai_suggestions enable row level security;

-- PROFILES
drop policy if exists "profiles_select_own_or_household" on public.profiles;
create policy "profiles_select_own_or_household"
  on public.profiles for select
  using (
    id = auth.uid()
    or (household_id is not null and household_id = public.current_user_household_id())
  );

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- HOUSEHOLDS
drop policy if exists "households_select_member" on public.households;
create policy "households_select_member"
  on public.households for select
  using (
    id = public.current_user_household_id()
    or created_by = auth.uid()
  );

drop policy if exists "households_insert_authenticated" on public.households;
create policy "households_insert_authenticated"
  on public.households for insert
  with check (auth.uid() is not null);

drop policy if exists "households_update_member" on public.households;
create policy "households_update_member"
  on public.households for update
  using (id = public.current_user_household_id())
  with check (id = public.current_user_household_id());

-- BUDGET JARS
drop policy if exists "budget_jars_select_household" on public.budget_jars;
create policy "budget_jars_select_household"
  on public.budget_jars for select
  using (household_id = public.current_user_household_id());

drop policy if exists "budget_jars_insert_household" on public.budget_jars;
create policy "budget_jars_insert_household"
  on public.budget_jars for insert
  with check (household_id = public.current_user_household_id());

drop policy if exists "budget_jars_update_household" on public.budget_jars;
create policy "budget_jars_update_household"
  on public.budget_jars for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "budget_jars_delete_household" on public.budget_jars;
create policy "budget_jars_delete_household"
  on public.budget_jars for delete
  using (household_id = public.current_user_household_id());

-- EXPENSES (strictly enforces household scope AND hides others' private expenses)
drop policy if exists "expenses_select_household_and_privacy" on public.expenses;
create policy "expenses_select_household_and_privacy"
  on public.expenses for select
  using (
    household_id = public.current_user_household_id()
    and (is_private = false or user_id = auth.uid())
  );

drop policy if exists "expenses_insert_own_household" on public.expenses;
create policy "expenses_insert_own_household"
  on public.expenses for insert
  with check (
    household_id = public.current_user_household_id()
    and user_id = auth.uid()
  );

drop policy if exists "expenses_update_own" on public.expenses;
create policy "expenses_update_own"
  on public.expenses for update
  using (
    household_id = public.current_user_household_id()
    and user_id = auth.uid()
  )
  with check (
    household_id = public.current_user_household_id()
    and user_id = auth.uid()
  );

drop policy if exists "expenses_delete_own" on public.expenses;
create policy "expenses_delete_own"
  on public.expenses for delete
  using (
    household_id = public.current_user_household_id()
    and user_id = auth.uid()
  );

-- AI SUGGESTIONS
drop policy if exists "ai_suggestions_select_household" on public.ai_suggestions;
create policy "ai_suggestions_select_household"
  on public.ai_suggestions for select
  using (household_id = public.current_user_household_id());

drop policy if exists "ai_suggestions_insert_household" on public.ai_suggestions;
create policy "ai_suggestions_insert_household"
  on public.ai_suggestions for insert
  with check (household_id = public.current_user_household_id());

drop policy if exists "ai_suggestions_update_household" on public.ai_suggestions;
create policy "ai_suggestions_update_household"
  on public.ai_suggestions for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "ai_suggestions_delete_household" on public.ai_suggestions;
create policy "ai_suggestions_delete_household"
  on public.ai_suggestions for delete
  using (household_id = public.current_user_household_id());

-- Grant execute permissions on RPC helpers to authenticated users
grant execute on function public.create_household_with_defaults(text, numeric) to authenticated;
grant execute on function public.join_household_by_code(text) to authenticated;
