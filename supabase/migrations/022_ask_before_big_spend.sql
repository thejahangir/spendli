-- ============================================================================
-- Spendli Database Migration 022: Ask before a big spend
-- Run after 021. Safe to run again.
-- ============================================================================

-- 1. Spends of this much or more are asked first. Empty means it is off.
alter table public.households
  add column if not exists ask_above numeric(12, 2);

alter table public.households
  drop constraint if exists households_ask_above_check;
alter table public.households
  add constraint households_ask_above_check check (ask_above is null or ask_above > 0);

-- 2. What somebody would like to buy
create table if not exists public.spend_asks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  asked_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  what text not null check (char_length(btrim(what)) between 1 and 80),
  amount numeric(12, 2) not null check (amount > 0),
  note text check (char_length(btrim(note)) between 1 and 200),
  status text not null default 'open' check (status in ('open', 'bought', 'dropped')),
  created_at timestamptz not null default now()
);

create index if not exists spend_asks_household_idx
  on public.spend_asks (household_id, created_at desc);

-- 3. Everyone else has one answer, and can change it while it is open
create table if not exists public.spend_ask_answers (
  ask_id uuid not null references public.spend_asks(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  answer text not null check (answer in ('yes', 'talk')),
  created_at timestamptz not null default now(),
  primary key (ask_id, user_id)
);

create index if not exists spend_ask_answers_household_idx
  on public.spend_ask_answers (household_id);

alter table public.spend_asks enable row level security;
alter table public.spend_ask_answers enable row level security;

-- After a yes, nobody can change what was asked. Only whether it was bought.
revoke all on public.spend_asks from anon, authenticated;
grant select, insert on public.spend_asks to authenticated;
grant update (status) on public.spend_asks to authenticated;
revoke all on public.spend_ask_answers from anon, authenticated;
grant select, insert, update on public.spend_ask_answers to authenticated;

drop policy if exists "spend_asks_select" on public.spend_asks;
create policy "spend_asks_select"
  on public.spend_asks for select to authenticated
  using (household_id = public.current_user_household_id());

drop policy if exists "spend_asks_insert" on public.spend_asks;
create policy "spend_asks_insert"
  on public.spend_asks for insert to authenticated
  with check (
    asked_by = auth.uid()
    and status = 'open'
    and household_id = public.current_user_household_id()
  );

drop policy if exists "spend_asks_update" on public.spend_asks;
create policy "spend_asks_update"
  on public.spend_asks for update to authenticated
  using (
    asked_by = auth.uid()
    and household_id = public.current_user_household_id()
  )
  with check (asked_by = auth.uid());

-- Nobody says yes to themselves, or to something that is settled
create or replace function public.can_answer_ask(p_ask_id uuid, p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.spend_asks a
    where a.id = p_ask_id
      and a.household_id = p_household_id
      and a.household_id = public.current_user_household_id()
      and a.asked_by <> auth.uid()
      and a.status = 'open'
  );
$$;

revoke execute on function public.can_answer_ask(uuid, uuid) from public, anon;
grant execute on function public.can_answer_ask(uuid, uuid) to authenticated;

drop policy if exists "spend_ask_answers_select" on public.spend_ask_answers;
create policy "spend_ask_answers_select"
  on public.spend_ask_answers for select to authenticated
  using (household_id = public.current_user_household_id());

drop policy if exists "spend_ask_answers_insert" on public.spend_ask_answers;
create policy "spend_ask_answers_insert"
  on public.spend_ask_answers for insert to authenticated
  with check (
    user_id = auth.uid() and public.can_answer_ask(ask_id, household_id)
  );

drop policy if exists "spend_ask_answers_update" on public.spend_ask_answers;
create policy "spend_ask_answers_update"
  on public.spend_ask_answers for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid() and public.can_answer_ask(ask_id, household_id)
  );

-- 4. Questions and answers show on the other phones right away
do $$
begin
  alter publication supabase_realtime add table public.spend_asks;
exception
  when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.spend_ask_answers;
exception
  when duplicate_object then null;
end $$;

notify pgrst, 'reload schema';
