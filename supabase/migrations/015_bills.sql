-- ============================================================================
-- Spendli Database Migration 015: Upcoming Bills
-- Bills that come back by themselves, with their payments. Paying, undoing and
-- skipping save the spend, the balance and the bill together or not at all.
-- Safe to run more than once.
-- ============================================================================

-- 1. Bills and subscriptions. due_date is the next one that is not paid yet.
create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  -- What is expected next. 0 = not known yet.
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  category text not null default 'Bills',
  jar_id uuid references public.budget_jars(id) on delete set null,
  every_months smallint not null default 1 check (every_months between 1 and 12),
  -- Kept apart from due_date, so day 31 returns after a short month
  due_day smallint not null check (due_day between 1 and 31),
  due_date date not null,
  remind_days smallint not null default 3 check (remind_days between 0 and 15),
  is_subscription boolean not null default false,
  status text not null default 'active' check (status in ('active', 'stopped')),
  created_at timestamptz not null default now()
);

create index if not exists idx_bills_household
  on public.bills(household_id, status, due_date);

-- 2. Payments, one for each due date.
--    paid = added a spend, linked = the spend was there already,
--    done = paid without a spend, skip = nothing to pay this time
create table if not exists public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bill_id uuid not null references public.bills(id) on delete cascade,
  -- Deleting the spend anywhere in Spendli makes the bill unpaid again
  expense_id uuid unique references public.expenses(id) on delete cascade,
  kind text not null check (kind in ('paid', 'linked', 'done', 'skip')),
  due_date date not null,
  next_due date not null,
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  -- What was expected, so Undo can put it back
  amount_before numeric(12, 2) not null default 0,
  paid_on date not null default current_date,
  paid_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (bill_id, due_date)
);

create index if not exists idx_bill_payments_household
  on public.bill_payments(household_id, paid_on desc);

-- 3. Who can see and change what. Bills are stopped, never deleted.
alter table public.bills enable row level security;
alter table public.bill_payments enable row level security;

drop policy if exists "bills_select_household" on public.bills;
create policy "bills_select_household"
  on public.bills for select
  using (household_id = public.current_user_household_id());

drop policy if exists "bills_insert_household" on public.bills;
create policy "bills_insert_household"
  on public.bills for insert
  with check (household_id = public.current_user_household_id());

drop policy if exists "bills_update_household" on public.bills;
create policy "bills_update_household"
  on public.bills for update
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

-- Payments are only written by the functions below
drop policy if exists "bill_payments_select_household" on public.bill_payments;
create policy "bill_payments_select_household"
  on public.bill_payments for select
  using (household_id = public.current_user_household_id());

-- 4. The next date. Day 31 becomes the last day in a shorter month.
create or replace function public.next_bill_date(p_date date, p_day int, p_months int)
returns date
language sql
immutable
set search_path = public
as $$
  select least(
    m + (p_day - 1),
    (m + interval '1 month')::date - 1
  )
  from (
    select (date_trunc('month', p_date) + make_interval(months => p_months))::date as m
  ) t;
$$;

-- 5. Pay, tick off or skip. Sending the same payment again changes nothing.
--    Returns the saved amount.
create or replace function public.pay_bill(
  p_payment_id uuid,
  p_bill_id uuid,
  p_due_date date,
  p_kind text,
  p_amount numeric default 0,
  p_method text default 'bank',
  p_paid_on date default current_date,
  p_jar_id uuid default null,
  p_expense_id uuid default null
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_bill public.bills%rowtype;
  v_expense public.expenses%rowtype;
  v_expense_id uuid;
  v_amount numeric := round(coalesce(p_amount, 0), 2);
  v_paid_on date := coalesce(p_paid_on, current_date);
  v_saved numeric;
  v_next date;
begin
  -- Two phones paying at the same time wait for each other here
  perform 1 from public.households where id = h_id for update;
  if not found then
    raise exception 'NO_HOME';
  end if;

  select * into v_bill from public.bills
    where id = p_bill_id and household_id = h_id
    for update;
  if not found then
    raise exception 'BILL_NOT_FOUND';
  end if;

  select amount into v_saved from public.bill_payments
    where id = p_payment_id and bill_id = p_bill_id;
  if found then
    return v_saved;
  end if;

  if v_bill.status <> 'active' then
    raise exception 'BILL_NOT_FOUND';
  end if;
  if v_bill.due_date is distinct from p_due_date then
    raise exception 'ALREADY_PAID';
  end if;

  if p_kind = 'paid' then
    if v_amount <= 0 then
      raise exception 'BAD_AMOUNT';
    end if;
    if p_method is null or p_method not in ('cash', 'bank') then
      raise exception 'BAD_DETAILS';
    end if;
    insert into public.expenses
      (household_id, jar_id, user_id, amount, category, note, expense_date,
       is_recurring, is_private, payment_method)
    values (
      h_id,
      (select id from public.budget_jars where id = p_jar_id and household_id = h_id),
      auth.uid(), v_amount, v_bill.category, v_bill.name, v_paid_on,
      true, false, p_method
    )
    returning id into v_expense_id;

    update public.households
    set
      cash_in_hand_balance = cash_in_hand_balance - case when p_method = 'cash' then v_amount else 0 end,
      bank_balance = bank_balance - case when p_method = 'bank' then v_amount else 0 end
    where id = h_id;
  elsif p_kind = 'linked' then
    -- Only a shared spend of this family, and only for one bill
    select * into v_expense from public.expenses
      where id = p_expense_id and household_id = h_id and not is_private;
    if not found or exists (
      select 1 from public.bill_payments where expense_id = p_expense_id
    ) then
      raise exception 'SPEND_USED';
    end if;
    v_expense_id := v_expense.id;
    v_amount := v_expense.amount;
    v_paid_on := v_expense.expense_date;
  elsif p_kind = 'done' then
    v_amount := greatest(v_amount, 0);
  elsif p_kind = 'skip' then
    v_amount := 0;
  else
    raise exception 'BAD_DETAILS';
  end if;

  v_next := public.next_bill_date(v_bill.due_date, v_bill.due_day, v_bill.every_months);

  insert into public.bill_payments
    (id, household_id, bill_id, expense_id, kind, due_date, next_due, amount,
     amount_before, paid_on, paid_by)
  values (
    p_payment_id, h_id, p_bill_id, v_expense_id, p_kind, v_bill.due_date,
    v_next, v_amount, v_bill.amount, v_paid_on, auth.uid()
  );

  update public.bills
  set
    due_date = v_next,
    -- The last amount is the best guess for the next one
    amount = case when v_amount > 0 then v_amount else amount end
  where id = p_bill_id;

  return v_amount;
end;
$$;

-- 6. Undo: the bill waits again. A spend that came from paying is removed and
--    its money returned, once. A spend that was there before stays.
create or replace function public.undo_bill_payment(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_payment public.bill_payments%rowtype;
  v_expense public.expenses%rowtype;
begin
  perform 1 from public.households where id = h_id for update;

  delete from public.bill_payments
    where id = p_payment_id and household_id = h_id
    returning * into v_payment;
  if not found or v_payment.kind <> 'paid' then
    return;
  end if;

  delete from public.expenses
    where id = v_payment.expense_id and household_id = h_id
    returning * into v_expense;
  if not found then
    return;
  end if;

  update public.households
  set
    cash_in_hand_balance = cash_in_hand_balance + case when v_expense.payment_method = 'cash' then v_expense.amount else 0 end,
    bank_balance = bank_balance + case when v_expense.payment_method = 'bank' then v_expense.amount else 0 end
  where id = h_id;
end;
$$;

-- 7. A payment that goes away makes its bill due again, also when its spend
--    was deleted on another page. Changes made to the bill since then stay.
create or replace function public.bill_payment_gone()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.bills
  set
    due_date = old.due_date,
    amount = case when amount = old.amount and old.amount > 0 then old.amount_before else amount end
  where id = old.bill_id and due_date = old.next_due;
  return null;
end;
$$;

drop trigger if exists on_bill_payment_gone on public.bill_payments;
create trigger on_bill_payment_gone
  after delete on public.bill_payments
  for each row execute function public.bill_payment_gone();

-- A corrected spend corrects the bill's history too
create or replace function public.bill_spend_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.bills b
  set amount = new.amount
  from public.bill_payments p
  where p.expense_id = new.id and b.id = p.bill_id
    and b.due_date = p.next_due and b.amount = p.amount;
  update public.bill_payments
  set amount = new.amount, paid_on = new.expense_date
  where expense_id = new.id;
  return null;
end;
$$;

drop trigger if exists on_bill_spend_changed on public.expenses;
create trigger on_bill_spend_changed
  after update of amount, expense_date on public.expenses
  for each row
  when (old.amount is distinct from new.amount
    or old.expense_date is distinct from new.expense_date)
  execute function public.bill_spend_changed();

revoke execute on function public.pay_bill(uuid, uuid, date, text, numeric, text, date, uuid, uuid) from public, anon;
revoke execute on function public.undo_bill_payment(uuid) from public, anon;
revoke execute on function public.bill_payment_gone() from public, anon, authenticated;
revoke execute on function public.bill_spend_changed() from public, anon, authenticated;
grant execute on function public.pay_bill(uuid, uuid, date, text, numeric, text, date, uuid, uuid) to authenticated;
grant execute on function public.undo_bill_payment(uuid) to authenticated;

-- 8. The old lists were also made from private spends. Entries that carry the
--    note of a private spend, and of no shared one, are removed.
delete from public.recurring_subscriptions s
where s.detected_automatically
  and exists (
    select 1 from public.expenses e
    where e.household_id = s.household_id and e.is_private
      and lower(left(trim(coalesce(nullif(trim(e.note), ''), e.category)), 60)) = lower(trim(s.title))
  )
  and not exists (
    select 1 from public.expenses e
    where e.household_id = s.household_id and not e.is_private
      and lower(left(trim(coalesce(nullif(trim(e.note), ''), e.category)), 60)) = lower(trim(s.title))
  );

delete from public.ai_suggestions s
where exists (
    select 1 from public.expenses e
    where e.household_id = s.household_id and e.is_private
      and char_length(trim(e.note)) > 2
      and position(lower(left(trim(e.note), 28)) in lower(s.title)) > 0
  )
  and not exists (
    select 1 from public.expenses e
    where e.household_id = s.household_id and not e.is_private
      and char_length(trim(e.note)) > 2
      and position(lower(left(trim(e.note), 28)) in lower(s.title)) > 0
  );

-- 9. Subscriptions become bills. The same id, so running this again adds nothing.
--    Cancelled ones stay stopped. Old dates move to the next time.
insert into public.bills
  (id, household_id, name, amount, category, every_months, due_day, due_date,
   is_subscription, status, created_at)
select
  s.id, s.household_id, left(trim(s.title), 60), s.amount, 'Bills',
  t.months, extract(day from s.next_due_date),
  case when s.next_due_date >= current_date then s.next_due_date
  else (
    select min(d) from (
      select public.next_bill_date(
        s.next_due_date, extract(day from s.next_due_date)::int, t.months * n
      ) d
      from generate_series(1, 240) n
    ) x
    where d >= current_date
  ) end,
  true,
  case when s.status = 'active' then 'active' else 'stopped' end,
  s.created_at
from public.recurring_subscriptions s
cross join lateral (
  select case when s.billing_cycle = 'yearly' then 12 else 1 end as months
) t
where s.next_due_date > current_date - 3650
  -- Helpers & Monthly Pay has these already
  and not exists (
    select 1 from public.vendors v
    where v.household_id = s.household_id
      and lower(trim(v.name)) = lower(trim(s.title))
  )
on conflict (id) do nothing;

-- 10. Changes show on the other phones right away
do $$
begin
  alter publication supabase_realtime add table public.bills;
exception
  when duplicate_object then null;
end $$;
