-- ============================================================================
-- Spendli Database Migration 018: Family replies and "Remind me tomorrow"
-- Run after 017. Safe to run again.
-- ============================================================================

-- 1. Small replies on a spend: a heart, a thank you, a question, its answer
create table if not exists public.spend_replies (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('heart', 'thanks', 'ask', 'answer')),
  body text,
  created_at timestamptz not null default now(),
  unique (expense_id, user_id, kind),
  -- Only an answer has words of its own
  constraint spend_replies_body check (
    case when kind = 'answer'
      then body is not null and char_length(btrim(body)) between 1 and 200
      else body is null
    end
  )
);

create index if not exists spend_replies_household_idx
  on public.spend_replies (household_id, created_at desc);

alter table public.spend_replies enable row level security;

-- Only shared spends of my family. Others reply, the person who added it answers.
create or replace function public.can_reply(
  p_expense_id uuid, p_household_id uuid, p_kind text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.expenses e
    where e.id = p_expense_id
      and e.household_id = p_household_id
      and e.household_id = public.current_user_household_id()
      and not e.is_private
      and (e.user_id = auth.uid()) = (p_kind = 'answer')
  );
$$;

revoke execute on function public.can_reply(uuid, uuid, text) from public, anon;
grant execute on function public.can_reply(uuid, uuid, text) to authenticated;

drop policy if exists "spend_replies_select" on public.spend_replies;
create policy "spend_replies_select"
  on public.spend_replies for select to authenticated
  using (
    household_id = public.current_user_household_id()
    and exists (
      select 1 from public.expenses e where e.id = expense_id and not e.is_private
    )
  );

drop policy if exists "spend_replies_insert" on public.spend_replies;
create policy "spend_replies_insert"
  on public.spend_replies for insert to authenticated
  with check (
    user_id = auth.uid() and public.can_reply(expense_id, household_id, kind)
  );

drop policy if exists "spend_replies_update" on public.spend_replies;
create policy "spend_replies_update"
  on public.spend_replies for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid() and public.can_reply(expense_id, household_id, kind)
  );

drop policy if exists "spend_replies_delete" on public.spend_replies;
create policy "spend_replies_delete"
  on public.spend_replies for delete to authenticated
  using (user_id = auth.uid());

-- 2. "Remind me tomorrow" on a bill. It is only about the person who tapped it.
create table if not exists public.bill_snoozes (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  bill_id uuid not null references public.bills(id) on delete cascade,
  remind_on date not null,
  primary key (user_id, bill_id)
);

alter table public.bill_snoozes enable row level security;

drop policy if exists "bill_snoozes_own" on public.bill_snoozes;
create policy "bill_snoozes_own"
  on public.bill_snoozes for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.bills b
      where b.id = bill_id and b.household_id = public.current_user_household_id()
    )
  );

-- 3. Replies show on the other phones right away
do $$
begin
  alter publication supabase_realtime add table public.spend_replies;
exception
  when duplicate_object then null;
end $$;

notify pgrst, 'reload schema';
