-- ============================================================================
-- Spendli Database Migration 011: Helpers & Monthly Pay
-- Keeps every payment, early payment and absent day, so a month starts by
-- itself and an undone payment returns its money. Safe to run more than once.
-- ============================================================================

-- 1. Helpers: what they are, the pay day, and the first month to pay
alter table public.vendors
  add column if not exists kind text check (kind in ('person', 'delivery', 'bill')),
  add column if not exists pay_day smallint check (pay_day between 1 and 31),
  add column if not exists start_month date,
  -- Changes with every payment or absent day, so other phones refresh live
  add column if not exists changed_at timestamptz not null default now();

update public.vendors
set kind = case
  when name ~* 'milk|newspaper|\mpaper\M|water can|flower' then 'delivery'
  when name ~* 'wi-?fi|internet|broadband|cable|\mdth\M|society|maintenance|\mrent\M|electric|\mgas\M|water|\mbills?\M|recharge|insurance|\memi\M|subscription' then 'bill'
  else 'person'
end
where kind is null;

update public.vendors
set pay_day = extract(day from due_date)
where pay_day is null;

-- 2. Payments. One "full" or "skip" for each helper and month.
--    full = paid, skip = paid outside Spendli, early = part of it given early
create table if not exists public.helper_payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  -- Deleting the spend anywhere in Spendli removes the payment too
  expense_id uuid references public.expenses(id) on delete cascade,
  kind text not null check (kind in ('full', 'early', 'skip')),
  month date not null check (extract(day from month) = 1),
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  payment_method text not null default 'cash' check (payment_method in ('cash', 'bank')),
  paid_on date not null default current_date,
  absent_days smallint not null default 0 check (absent_days >= 0),
  -- How much of the money given early came off this payment
  early_used numeric(12, 2) not null default 0 check (early_used >= 0),
  paid_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_helper_payments_once_a_month
  on public.helper_payments(vendor_id, month) where kind <> 'early';
create index if not exists idx_helper_payments_household
  on public.helper_payments(household_id, paid_on desc);
create index if not exists idx_helper_payments_expense
  on public.helper_payments(expense_id);

-- 3. Absent days. settled_by is the payment they were taken off from.
create table if not exists public.helper_absences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  absent_on date not null,
  added_by uuid references public.profiles(id) on delete set null,
  settled_by uuid references public.helper_payments(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (vendor_id, absent_on)
);

create index if not exists idx_helper_absences_household
  on public.helper_absences(household_id, absent_on desc);
create index if not exists idx_helper_absences_settled
  on public.helper_absences(settled_by);

-- 4. Earlier payments become history. Runs only the first time.
insert into public.helper_payments
  (household_id, vendor_id, expense_id, kind, month, amount, payment_method,
   paid_on, absent_days, paid_by, created_at)
select distinct on (e.vendor_id, date_trunc('month', e.expense_date))
  e.household_id, e.vendor_id, e.id, 'full',
  date_trunc('month', e.expense_date)::date, e.amount, e.payment_method,
  e.expense_date,
  coalesce(substring(e.note from '\((\d{1,2}) absent day')::smallint, 0),
  e.user_id, e.created_at
from public.expenses e
join public.vendors v on v.id = e.vendor_id
where v.start_month is null
  -- A helper shown as unpaid now must still be payable this month
  and (v.status = 'paid'
    or e.expense_date < date_trunc('month', current_date)::date)
order by e.vendor_id, date_trunc('month', e.expense_date), e.created_at desc
on conflict do nothing;

update public.vendors
set start_month = date_trunc('month', current_date)::date
where start_month is null;

-- 5. Who can see and change what
alter table public.helper_payments enable row level security;
alter table public.helper_absences enable row level security;

-- Payments are only written by the functions below
drop policy if exists "helper_payments_select_household" on public.helper_payments;
create policy "helper_payments_select_household"
  on public.helper_payments for select
  using (household_id = public.current_user_household_id());

drop policy if exists "helper_absences_select_household" on public.helper_absences;
create policy "helper_absences_select_household"
  on public.helper_absences for select
  using (household_id = public.current_user_household_id());

drop policy if exists "helper_absences_insert_household" on public.helper_absences;
create policy "helper_absences_insert_household"
  on public.helper_absences for insert
  with check (
    household_id = public.current_user_household_id()
    and added_by = auth.uid()
    and settled_by is null
    and exists (
      select 1 from public.vendors v
      where v.id = vendor_id
        and v.household_id = public.current_user_household_id()
    )
  );

drop policy if exists "helper_absences_delete_household" on public.helper_absences;
create policy "helper_absences_delete_household"
  on public.helper_absences for delete
  using (
    household_id = public.current_user_household_id()
    and settled_by is null
  );

-- 6. Pay: the spend, the balance and the payment are saved together or not at all.
--    Sending the same payment again changes nothing. Returns the saved amount.
create or replace function public.pay_helper(
  p_payment_id uuid,
  p_vendor_id uuid,
  p_kind text,
  p_month date,
  p_amount numeric,
  p_method text,
  p_paid_on date,
  p_category text,
  p_note text,
  p_jar_id uuid default null,
  p_absent_days int default 0,
  p_absence_ids uuid[] default '{}',
  p_early_used numeric default 0
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_expense_id uuid;
  v_amount numeric := case when p_kind = 'skip' then 0 else round(p_amount, 2) end;
  v_saved numeric;
  v_early_left numeric;
begin
  -- The lock makes two phones paying the same helper wait for each other
  perform 1 from public.vendors
    where id = p_vendor_id and household_id = h_id
    for update;
  if not found then
    raise exception 'HELPER_NOT_FOUND';
  end if;

  select amount into v_saved from public.helper_payments
    where id = p_payment_id and vendor_id = p_vendor_id;
  if found then
    return v_saved;
  end if;

  if v_amount is null or v_amount < 0 or (p_kind = 'early' and v_amount = 0) then
    raise exception 'BAD_AMOUNT';
  end if;

  if p_kind <> 'early' then
    if exists (
      select 1 from public.helper_payments
      where vendor_id = p_vendor_id and month = p_month and kind <> 'early'
    ) then
      raise exception 'ALREADY_PAID';
    end if;

    select coalesce(sum(case when kind = 'early' then amount else -early_used end), 0)
      into v_early_left
      from public.helper_payments where vendor_id = p_vendor_id;
    if coalesce(p_early_used, 0) > v_early_left then
      raise exception 'CHANGED';
    end if;
  end if;

  if v_amount > 0 then
    insert into public.expenses
      (household_id, jar_id, vendor_id, user_id, amount, category, note,
       expense_date, is_recurring, is_private, payment_method)
    values (
      h_id,
      (select id from public.budget_jars where id = p_jar_id and household_id = h_id),
      p_vendor_id, auth.uid(), v_amount, p_category, p_note,
      p_paid_on, p_kind = 'full', false, p_method
    )
    returning id into v_expense_id;

    update public.households
    set
      cash_in_hand_balance = cash_in_hand_balance - case when p_method = 'cash' then v_amount else 0 end,
      bank_balance = bank_balance - case when p_method = 'bank' then v_amount else 0 end
    where id = h_id;
  end if;

  insert into public.helper_payments
    (id, household_id, vendor_id, expense_id, kind, month, amount,
     payment_method, paid_on, absent_days, early_used, paid_by)
  values (
    p_payment_id, h_id, p_vendor_id, v_expense_id, p_kind, p_month, v_amount,
    p_method, p_paid_on,
    case when p_kind = 'early' then 0 else coalesce(p_absent_days, 0) end,
    case when p_kind = 'early' then 0 else coalesce(p_early_used, 0) end,
    auth.uid()
  );

  if p_kind <> 'early' then
    update public.helper_absences
    set settled_by = p_payment_id
    where vendor_id = p_vendor_id
      and settled_by is null
      and id = any (p_absence_ids);
  end if;

  return v_amount;
end;
$$;

-- 7. Undo: removes the spend and returns the money, once.
create or replace function public.undo_helper_payment(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_vendor_id uuid;
  v_payment public.helper_payments;
  v_early_left numeric;
begin
  select vendor_id into v_vendor_id from public.helper_payments
    where id = p_payment_id and household_id = h_id;
  perform 1 from public.vendors where id = v_vendor_id for update;

  delete from public.helper_payments
    where id = p_payment_id and household_id = h_id
    returning * into v_payment;
  if not found then
    -- Already undone, perhaps on another phone
    return;
  end if;

  if v_payment.kind = 'early' then
    select coalesce(sum(case when kind = 'early' then amount else -early_used end), 0)
      into v_early_left
      from public.helper_payments where vendor_id = v_vendor_id;
    if v_early_left < 0 then
      raise exception 'EARLY_USED';
    end if;
  end if;

  if v_payment.expense_id is not null then
    delete from public.expenses where id = v_payment.expense_id;
    update public.households
    set
      cash_in_hand_balance = cash_in_hand_balance + case when v_payment.payment_method = 'cash' then v_payment.amount else 0 end,
      bank_balance = bank_balance + case when v_payment.payment_method = 'bank' then v_payment.amount else 0 end
    where id = h_id;
  end if;
end;
$$;

revoke execute on function public.pay_helper(uuid, uuid, text, date, numeric, text, date, text, text, uuid, int, uuid[], numeric) from public, anon;
revoke execute on function public.undo_helper_payment(uuid) from public, anon;
grant execute on function public.pay_helper(uuid, uuid, text, date, numeric, text, date, text, text, uuid, int, uuid[], numeric) to authenticated;
grant execute on function public.undo_helper_payment(uuid) to authenticated;

-- 8. Live refresh on other phones
create or replace function public.mark_helper_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.vendors set changed_at = now()
  where id = coalesce(new.vendor_id, old.vendor_id);
  return null;
end;
$$;

drop trigger if exists on_helper_payment_change on public.helper_payments;
create trigger on_helper_payment_change
  after insert or delete on public.helper_payments
  for each row execute function public.mark_helper_changed();

drop trigger if exists on_helper_absence_change on public.helper_absences;
create trigger on_helper_absence_change
  after insert or delete on public.helper_absences
  for each row execute function public.mark_helper_changed();

do $$
begin
  alter publication supabase_realtime add table public.vendors;
exception
  when duplicate_object then null;
end $$;
