-- ============================================================================
-- Spendli Database Migration 003: Additive Extensions
-- Adds Purse Sync (Cash vs Bank), Rainy Day Savings, Helpers/Vendors Diary,
-- and Connected Household Shopping List without altering or dropping existing data.
-- ============================================================================

-- 1. Extend households with Cash, Bank, and Rainy Day Savings balances
alter table public.households
  add column if not exists cash_in_hand_balance numeric(12, 2) not null default 0,
  add column if not exists bank_balance numeric(12, 2) not null default 0,
  add column if not exists rainy_day_savings numeric(12, 2) not null default 0;

-- 2. Create Vendors / Local Helpers Diary table
create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  default_amount numeric(12, 2) not null default 0 check (default_amount >= 0),
  due_date date not null default current_date,
  status text not null default 'unpaid' check (status in ('paid', 'unpaid')),
  created_at timestamptz not null default now()
);

create index if not exists idx_vendors_household on public.vendors(household_id, status, due_date);

-- 3. Extend expenses with payment_method ('cash' | 'bank') and nullable vendor_id
alter table public.expenses
  add column if not exists payment_method text not null default 'bank' check (payment_method in ('cash', 'bank')),
  add column if not exists vendor_id uuid references public.vendors(id) on delete set null;

create index if not exists idx_expenses_vendor on public.expenses(vendor_id);

-- 4. Create Connected Household Shopping List table
create table if not exists public.shopping_list (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  item_name text not null check (char_length(trim(item_name)) > 0),
  estimated_cost numeric(12, 2),
  added_by uuid not null references public.profiles(id) on delete cascade,
  is_checked boolean not null default false,
  checked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_shopping_list_household on public.shopping_list(household_id, is_checked, created_at desc);

-- ============================================================================
-- Atomic Balance Adjustment Helper (Prevents concurrent overwrite races)
-- ============================================================================

create or replace function public.adjust_household_balances(
  p_cash_delta numeric default 0,
  p_bank_delta numeric default 0,
  p_savings_delta numeric default 0
)
returns public.households
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  updated_household public.households;
begin
  if h_id is null then
    raise exception 'No family home found for your account.';
  end if;

  update public.households
  set
    cash_in_hand_balance = cash_in_hand_balance + coalesce(p_cash_delta, 0),
    bank_balance = bank_balance + coalesce(p_bank_delta, 0),
    rainy_day_savings = greatest(0, rainy_day_savings + coalesce(p_savings_delta, 0))
  where id = h_id
  returning * into updated_household;

  return updated_household;
end;
$$;

grant execute on function public.adjust_household_balances(numeric, numeric, numeric) to authenticated;

-- ============================================================================
-- Row-Level Security (RLS) Policies for New Tables
-- ============================================================================

alter table public.vendors enable row level security;
alter table public.shopping_list enable row level security;

-- VENDORS (scoped to household_id)
drop policy if exists "vendors_select_household" on public.vendors;
create policy "vendors_select_household"
  on public.vendors for select
  using (household_id = public.current_user_household_id());

drop policy if exists "vendors_insert_household" on public.vendors;
create policy "vendors_insert_household"
  on public.vendors for insert
  with check (household_id = public.current_user_household_id());

drop policy if exists "vendors_update_household" on public.vendors;
create policy "vendors_update_household"
  on public.vendors for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "vendors_delete_household" on public.vendors;
create policy "vendors_delete_household"
  on public.vendors for delete
  using (household_id = public.current_user_household_id());

-- SHOPPING LIST (scoped to household_id)
drop policy if exists "shopping_list_select_household" on public.shopping_list;
create policy "shopping_list_select_household"
  on public.shopping_list for select
  using (household_id = public.current_user_household_id());

drop policy if exists "shopping_list_insert_household" on public.shopping_list;
create policy "shopping_list_insert_household"
  on public.shopping_list for insert
  with check (
    household_id = public.current_user_household_id()
    and added_by = auth.uid()
  );

drop policy if exists "shopping_list_update_household" on public.shopping_list;
create policy "shopping_list_update_household"
  on public.shopping_list for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "shopping_list_delete_household" on public.shopping_list;
create policy "shopping_list_delete_household"
  on public.shopping_list for delete
  using (household_id = public.current_user_household_id());
