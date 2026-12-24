-- ============================================================================
-- Spendli Database Migration 023: Spends without internet, and udhaar
-- Run after 022. Safe to run again.
-- ============================================================================

-- 1. Save a spend and take it from the balance, together or not at all.
--    A phone with weak internet may send the same spend again. That changes
--    nothing. Returns false when the spend was there already.
create or replace function public.add_spend(
  p_id uuid,
  p_household_id uuid,
  p_amount numeric,
  p_category text,
  p_note text,
  p_jar_id uuid,
  p_day date,
  p_method text,
  p_private boolean default false,
  p_recurring boolean default false,
  p_receipt_url text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_amount numeric := round(p_amount, 2);
begin
  -- Kept on the phone, and the person has moved to another family since
  if h_id is null or h_id is distinct from p_household_id then
    raise exception 'WRONG_HOME';
  end if;
  if v_amount is null or v_amount <= 0 then
    raise exception 'BAD_AMOUNT';
  end if;
  if p_id is null or p_day is null or p_method is null
    or p_method not in ('cash', 'bank') then
    raise exception 'BAD_DETAILS';
  end if;

  -- Same order as the other money functions: the household first
  perform 1 from public.households where id = h_id for update;

  insert into public.expenses
    (id, household_id, jar_id, user_id, amount, category, note, receipt_url,
     expense_date, is_recurring, is_private, payment_method)
  values (
    p_id, h_id,
    -- The budget can be deleted by now
    (select id from public.budget_jars where id = p_jar_id and household_id = h_id),
    auth.uid(), v_amount, coalesce(nullif(trim(p_category), ''), 'Others'),
    nullif(trim(p_note), ''), p_receipt_url, p_day,
    coalesce(p_recurring, false), coalesce(p_private, false), p_method
  )
  on conflict (id) do nothing;
  if not found then
    return false;
  end if;

  update public.households
  set
    cash_in_hand_balance = cash_in_hand_balance - case when p_method = 'cash' then v_amount else 0 end,
    bank_balance = bank_balance - case when p_method = 'bank' then v_amount else 0 end
  where id = h_id;
  return true;
end;
$$;

revoke execute on function public.add_spend(uuid, uuid, numeric, text, text, uuid, date, text, boolean, boolean, text) from public, anon;
grant execute on function public.add_spend(uuid, uuid, numeric, text, text, uuid, date, text, boolean, boolean, text) to authenticated;

-- 2. People and shops the family has udhaar with
create table if not exists public.udhaar_people (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  phone text check (char_length(phone) <= 24),
  kind text not null default 'person' check (kind in ('person', 'shop')),
  -- Above zero: they have to give us. Below zero: we have to give them.
  -- Only changed by the entries below.
  balance numeric(12, 2) not null default 0,
  -- The day it should be settled
  due_on date,
  -- Changes with every entry, so the other phones hear about it
  changed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists udhaar_people_household_idx
  on public.udhaar_people (household_id);

-- 3. What happened. gave = money went to them, got = money came from them,
--    credit = things were taken from a shop, to be paid later
create table if not exists public.udhaar_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  person_id uuid not null references public.udhaar_people(id) on delete cascade,
  kind text not null check (kind in ('gave', 'got', 'credit')),
  amount numeric(12, 2) not null check (amount > 0),
  -- none = the cash and bank balance stays the same
  place text not null default 'none' check (place in ('cash', 'bank', 'none')),
  happened_on date not null default current_date,
  note text check (char_length(note) <= 120),
  -- Paying a shop can also be a spend
  expense_id uuid unique references public.expenses(id) on delete set null,
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind <> 'credit' or place = 'none')
);

create index if not exists udhaar_entries_person_idx
  on public.udhaar_entries (person_id, happened_on desc, created_at desc);

-- 4. Only the family sees it. Entries are only written by the functions below.
alter table public.udhaar_people enable row level security;
alter table public.udhaar_entries enable row level security;

revoke all on public.udhaar_people from anon, authenticated;
grant select, delete on public.udhaar_people to authenticated;
grant update (name, phone, due_on) on public.udhaar_people to authenticated;
revoke all on public.udhaar_entries from anon, authenticated;
grant select on public.udhaar_entries to authenticated;

drop policy if exists "udhaar_people_select" on public.udhaar_people;
create policy "udhaar_people_select"
  on public.udhaar_people for select to authenticated
  using (household_id = public.current_user_household_id());

drop policy if exists "udhaar_people_update" on public.udhaar_people;
create policy "udhaar_people_update"
  on public.udhaar_people for update to authenticated
  using (household_id = public.current_user_household_id())
  with check (household_id = public.current_user_household_id());

drop policy if exists "udhaar_people_delete" on public.udhaar_people;
create policy "udhaar_people_delete"
  on public.udhaar_people for delete to authenticated
  using (household_id = public.current_user_household_id());

drop policy if exists "udhaar_entries_select" on public.udhaar_entries;
create policy "udhaar_entries_select"
  on public.udhaar_entries for select to authenticated
  using (household_id = public.current_user_household_id());

-- 5. The balance always follows the entries
create or replace function public.udhaar_entry_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_change numeric := 0;
begin
  if tg_op <> 'INSERT' then
    v_change := v_change - case when old.kind = 'gave' then old.amount else -old.amount end;
  end if;
  if tg_op <> 'DELETE' then
    v_change := v_change + case when new.kind = 'gave' then new.amount else -new.amount end;
  end if;
  update public.udhaar_people
  set
    balance = balance + v_change,
    -- Settled, so there is no day to wait for
    due_on = case when balance + v_change = 0 then null else due_on end,
    changed_at = now()
  where id = case when tg_op = 'DELETE' then old.person_id else new.person_id end;
  return null;
end;
$$;

drop trigger if exists on_udhaar_entry_changed on public.udhaar_entries;
create trigger on_udhaar_entry_changed
  after insert or delete or update of amount, kind on public.udhaar_entries
  for each row execute function public.udhaar_entry_changed();

-- 6. Write down what happened. The person, the entry, the balance and the
--    spend are saved together or not at all. Sending it again changes nothing.
create or replace function public.save_udhaar(
  p_id uuid,
  p_person_id uuid,
  p_name text,
  p_phone text,
  p_person_kind text,
  p_kind text,
  p_amount numeric,
  p_place text,
  p_day date,
  p_note text default null,
  p_due_on date default null,
  p_as_spend boolean default false,
  p_category text default null,
  p_jar_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_amount numeric := round(p_amount, 2);
  v_name text;
  v_expense_id uuid;
  v_sign int := case when p_kind = 'gave' then -1 else 1 end;
begin
  perform 1 from public.households where id = h_id for update;
  if not found then
    raise exception 'NO_HOME';
  end if;
  if exists (
    select 1 from public.udhaar_entries where id = p_id and household_id = h_id
  ) then
    return;
  end if;
  if v_amount is null or v_amount <= 0 then
    raise exception 'BAD_AMOUNT';
  end if;
  if p_id is null or p_person_id is null or p_day is null
    or p_kind is null or p_kind not in ('gave', 'got', 'credit')
    or p_place is null or p_place not in ('cash', 'bank', 'none')
    or (p_kind = 'credit' and p_place <> 'none')
    or (coalesce(p_as_spend, false) and (p_kind <> 'gave' or p_place = 'none')) then
    raise exception 'BAD_DETAILS';
  end if;

  if nullif(trim(p_name), '') is not null then
    insert into public.udhaar_people (id, household_id, name, phone, kind)
    values (p_person_id, h_id, trim(p_name), nullif(trim(p_phone), ''), coalesce(p_person_kind, 'person'))
    on conflict (id) do nothing;
  end if;
  select name into v_name from public.udhaar_people
    where id = p_person_id and household_id = h_id
    for update;
  if not found then
    raise exception 'PERSON_NOT_FOUND';
  end if;

  if coalesce(p_as_spend, false) then
    insert into public.expenses
      (household_id, jar_id, user_id, amount, category, note, expense_date,
       is_recurring, is_private, payment_method)
    values (
      h_id,
      (select id from public.budget_jars where id = p_jar_id and household_id = h_id),
      auth.uid(), v_amount, coalesce(nullif(trim(p_category), ''), 'Others'),
      v_name, p_day, false, false, p_place
    )
    returning id into v_expense_id;
  end if;

  update public.udhaar_people set due_on = p_due_on where id = p_person_id;
  insert into public.udhaar_entries
    (id, household_id, person_id, kind, amount, place, happened_on, note,
     expense_id, added_by)
  values (
    p_id, h_id, p_person_id, p_kind, v_amount, p_place, p_day,
    nullif(trim(p_note), ''), v_expense_id, auth.uid()
  );

  update public.households
  set
    cash_in_hand_balance = cash_in_hand_balance + case when p_place = 'cash' then v_sign * v_amount else 0 end,
    bank_balance = bank_balance + case when p_place = 'bank' then v_sign * v_amount else 0 end
  where id = h_id;
end;
$$;

-- 7. Take an entry back, with its spend. The money returns, once.
create or replace function public.delete_udhaar(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_entry public.udhaar_entries%rowtype;
  v_sign int;
begin
  perform 1 from public.households where id = h_id for update;

  delete from public.udhaar_entries
    where id = p_id and household_id = h_id
    returning * into v_entry;
  if not found then
    return;
  end if;
  if v_entry.expense_id is not null then
    delete from public.expenses
      where id = v_entry.expense_id and household_id = h_id;
  end if;

  v_sign := case when v_entry.kind = 'gave' then 1 else -1 end;
  update public.households
  set
    cash_in_hand_balance = cash_in_hand_balance + case when v_entry.place = 'cash' then v_sign * v_entry.amount else 0 end,
    bank_balance = bank_balance + case when v_entry.place = 'bank' then v_sign * v_entry.amount else 0 end
  where id = h_id;
end;
$$;

revoke execute on function public.save_udhaar(uuid, uuid, text, text, text, text, numeric, text, date, text, date, boolean, text, uuid) from public, anon;
grant execute on function public.save_udhaar(uuid, uuid, text, text, text, text, numeric, text, date, text, date, boolean, text, uuid) to authenticated;
revoke execute on function public.delete_udhaar(uuid) from public, anon;
grant execute on function public.delete_udhaar(uuid) to authenticated;

-- 8. A spend that is deleted or corrected on another page does the same to its
--    entry. When somebody deletes their account their spends go, but the shop
--    was paid, so the entry stays.
create or replace function public.udhaar_spend_gone()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.profiles where id = old.user_id) then
    delete from public.udhaar_entries where expense_id = old.id;
  end if;
  return old;
end;
$$;

drop trigger if exists on_udhaar_spend_gone on public.expenses;
create trigger on_udhaar_spend_gone
  before delete on public.expenses
  for each row execute function public.udhaar_spend_gone();

create or replace function public.udhaar_spend_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.udhaar_entries
  set amount = new.amount, place = new.payment_method, happened_on = new.expense_date
  where expense_id = new.id;
  return null;
end;
$$;

drop trigger if exists on_udhaar_spend_changed on public.expenses;
create trigger on_udhaar_spend_changed
  after update of amount, payment_method, expense_date on public.expenses
  for each row
  when (old.amount is distinct from new.amount
    or old.payment_method is distinct from new.payment_method
    or old.expense_date is distinct from new.expense_date)
  execute function public.udhaar_spend_changed();

-- 9. Changes show on the other phones right away
do $$
begin
  alter publication supabase_realtime add table public.udhaar_people;
exception
  when duplicate_object then null;
end $$;

notify pgrst, 'reload schema';
