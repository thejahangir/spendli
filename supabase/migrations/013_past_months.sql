-- ============================================================================
-- Spendli Database Migration 013: Past Months
-- Remembers the budget of every month, and lets a saved spend be corrected
-- together with the balance. Safe to run more than once.
-- ============================================================================

-- 1. One row for each month in which a budget was set or changed. The budget
--    of a month is the newest row up to that month.
create table if not exists public.budget_history (
  household_id uuid not null references public.households(id) on delete cascade,
  -- A budget_jars id, or the household id for the whole family budget
  budget_id uuid not null,
  month date not null,
  amount numeric(12, 2) not null,
  primary key (household_id, budget_id, month)
);

alter table public.budget_history enable row level security;

-- Only the functions below write here
drop policy if exists "budget_history_select_household" on public.budget_history;
create policy "budget_history_select_household"
  on public.budget_history for select
  using (household_id = public.current_user_household_id());

create or replace function public.remember_budget()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_month date := date_trunc('month', now() at time zone 'Asia/Kolkata')::date;
begin
  if tg_table_name = 'households' then
    insert into public.budget_history (household_id, budget_id, month, amount)
    values (new.id, new.id, v_month, new.monthly_budget_limit)
    on conflict (household_id, budget_id, month) do update set amount = excluded.amount;
  else
    insert into public.budget_history (household_id, budget_id, month, amount)
    values (new.household_id, new.id, v_month, new.monthly_limit)
    on conflict (household_id, budget_id, month) do update set amount = excluded.amount;
  end if;
  return null;
end;
$$;

drop trigger if exists remember_family_budget on public.households;
create trigger remember_family_budget
  after insert or update of monthly_budget_limit on public.households
  for each row execute function public.remember_budget();

drop trigger if exists remember_jar_budget on public.budget_jars;
create trigger remember_jar_budget
  after insert or update of monthly_limit on public.budget_jars
  for each row execute function public.remember_budget();

-- Start with the budgets of today
insert into public.budget_history (household_id, budget_id, month, amount)
select id, id, date_trunc('month', now() at time zone 'Asia/Kolkata')::date, monthly_budget_limit
from public.households
where not exists (
  select 1 from public.budget_history b where b.budget_id = households.id
);

insert into public.budget_history (household_id, budget_id, month, amount)
select household_id, id, date_trunc('month', now() at time zone 'Asia/Kolkata')::date, monthly_limit
from public.budget_jars
where not exists (
  select 1 from public.budget_history b where b.budget_id = budget_jars.id
);

-- 2. Correct a spend. The spend and the balance change together or not at all,
--    and sending the same change again changes nothing.
create or replace function public.change_expense(
  p_id uuid,
  p_amount numeric,
  p_note text,
  p_category text,
  p_jar_id uuid,
  p_method text,
  p_day date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_old public.expenses%rowtype;
  v_amount numeric := round(p_amount, 2);
  v_cash numeric := 0;
  v_bank numeric := 0;
begin
  -- Same order as the other money functions: the household first
  perform 1 from public.households where id = h_id for update;

  select * into v_old from public.expenses
    where id = p_id and household_id = h_id and user_id = auth.uid()
    for update;
  if not found then
    raise exception 'NOT_YOURS';
  end if;
  if v_amount is null or v_amount <= 0 then
    raise exception 'BAD_AMOUNT';
  end if;
  if p_day is null or p_method is null or p_method not in ('cash', 'bank') then
    raise exception 'BAD_DETAILS';
  end if;
  -- A helper's payment record must keep matching its spend
  if v_old.vendor_id is not null and (
    v_old.amount <> v_amount
    or v_old.payment_method <> p_method
    or v_old.expense_date <> p_day
  ) then
    raise exception 'HELPER_PAY';
  end if;

  if v_old.payment_method = 'cash' then
    v_cash := v_old.amount;
  else
    v_bank := v_old.amount;
  end if;
  if p_method = 'cash' then
    v_cash := v_cash - v_amount;
  else
    v_bank := v_bank - v_amount;
  end if;

  update public.expenses
  set
    amount = v_amount,
    note = nullif(trim(p_note), ''),
    category = coalesce(nullif(trim(p_category), ''), category),
    jar_id = (select id from public.budget_jars where id = p_jar_id and household_id = h_id),
    payment_method = p_method,
    expense_date = p_day
  where id = p_id;

  if v_cash <> 0 or v_bank <> 0 then
    update public.households
    set
      cash_in_hand_balance = cash_in_hand_balance + v_cash,
      bank_balance = bank_balance + v_bank
    where id = h_id;
  end if;
end;
$$;

revoke execute on function public.remember_budget() from public, anon, authenticated;
revoke execute on function public.change_expense(uuid, numeric, text, text, uuid, text, date) from public, anon;
grant execute on function public.change_expense(uuid, numeric, text, text, uuid, text, date) to authenticated;
