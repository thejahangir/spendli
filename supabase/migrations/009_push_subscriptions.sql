-- Phone push subscriptions so family alerts can reach a closed Spendli app.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  endpoint text not null,
  subscription jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

create index if not exists idx_push_subscriptions_household
  on public.push_subscriptions(household_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_household" on public.push_subscriptions;
create policy "push_subscriptions_select_household"
  on public.push_subscriptions for select
  using (household_id = public.current_user_household_id());

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own"
  on public.push_subscriptions for insert
  with check (
    user_id = auth.uid()
    and household_id = public.current_user_household_id()
  );

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own"
  on public.push_subscriptions for update
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and household_id = public.current_user_household_id()
  );

drop policy if exists "push_subscriptions_delete_household" on public.push_subscriptions;
create policy "push_subscriptions_delete_household"
  on public.push_subscriptions for delete
  using (household_id = public.current_user_household_id());
