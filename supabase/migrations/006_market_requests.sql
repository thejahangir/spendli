-- ============================================================================
-- Spendli Database Migration 006: Real-Time Market Errand & Family Requests
-- ============================================================================

-- 1. Create market_requests table
create table if not exists public.market_requests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  assigned_to uuid references public.profiles(id) on delete set null,
  title text not null default 'Market Run' check (char_length(trim(title)) > 0),
  status text not null default 'open' check (status in ('open', 'in_progress', 'completed')),
  total_spent numeric(12, 2),
  payment_method text not null default 'bank' check (payment_method in ('cash', 'bank')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_market_requests_household_status
  on public.market_requests(household_id, status, created_at desc);

-- 2. Create market_request_items table
create table if not exists public.market_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.market_requests(id) on delete cascade,
  item_name text not null check (char_length(trim(item_name)) > 0),
  quantity_label text not null default '1 Pack',
  category text not null default 'Groceries',
  is_bought boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_market_request_items_request
  on public.market_request_items(request_id, is_bought);

-- 3. Enable Row-Level Security (RLS) scoped to household_id
alter table public.market_requests enable row level security;
alter table public.market_request_items enable row level security;

drop policy if exists "market_requests_select_household" on public.market_requests;
create policy "market_requests_select_household"
  on public.market_requests for select
  using (household_id = public.current_user_household_id());

drop policy if exists "market_requests_insert_household" on public.market_requests;
create policy "market_requests_insert_household"
  on public.market_requests for insert
  with check (
    household_id = public.current_user_household_id()
    and created_by = auth.uid()
  );

drop policy if exists "market_requests_update_household" on public.market_requests;
create policy "market_requests_update_household"
  on public.market_requests for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "market_requests_delete_household" on public.market_requests;
create policy "market_requests_delete_household"
  on public.market_requests for delete
  using (household_id = public.current_user_household_id());

drop policy if exists "market_request_items_select_household" on public.market_request_items;
create policy "market_request_items_select_household"
  on public.market_request_items for select
  using (
    exists (
      select 1 from public.market_requests r
      where r.id = request_id
        and r.household_id = public.current_user_household_id()
    )
  );

drop policy if exists "market_request_items_insert_household" on public.market_request_items;
create policy "market_request_items_insert_household"
  on public.market_request_items for insert
  with check (
    exists (
      select 1 from public.market_requests r
      where r.id = request_id
        and r.household_id = public.current_user_household_id()
    )
  );

drop policy if exists "market_request_items_update_household" on public.market_request_items;
create policy "market_request_items_update_household"
  on public.market_request_items for update
  using (
    exists (
      select 1 from public.market_requests r
      where r.id = request_id
        and r.household_id = public.current_user_household_id()
    )
  )
  with check (
    exists (
      select 1 from public.market_requests r
      where r.id = request_id
        and r.household_id = public.current_user_household_id()
    )
  );

drop policy if exists "market_request_items_delete_household" on public.market_request_items;
create policy "market_request_items_delete_household"
  on public.market_request_items for delete
  using (
    exists (
      select 1 from public.market_requests r
      where r.id = request_id
        and r.household_id = public.current_user_household_id()
    )
  );

-- 4. Enable Supabase Realtime for live market errands sync
do $$
begin
  alter publication supabase_realtime add table public.market_requests;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.market_request_items;
exception
  when duplicate_object then null;
end $$;
