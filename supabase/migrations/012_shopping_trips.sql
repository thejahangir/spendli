-- ============================================================================
-- Spendli Database Migration 012: Shopping List
-- Tick items now and pay once at the end. Adds quantity, type and urgent, and
-- lets a finished shopping trip be undone. Safe to run more than once.
-- ============================================================================

-- 1. settled_at is set when a trip is finished. A ticked item without it is
--    still in the basket. Only the first run closes the items ticked before.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'shopping_list'
      and column_name = 'settled_at'
  ) then
    alter table public.shopping_list add column settled_at timestamptz;
    update public.shopping_list
    set settled_at = coalesce(checked_at, now())
    where is_checked;
  end if;
end $$;

alter table public.shopping_list
  add column if not exists quantity_label text,
  add column if not exists category text,
  add column if not exists is_urgent boolean not null default false,
  add column if not exists checked_by uuid references public.profiles(id) on delete set null,
  -- All items that were paid together
  add column if not exists trip_id uuid,
  add column if not exists expense_id uuid references public.expenses(id) on delete set null;

create index if not exists idx_shopping_list_trip
  on public.shopping_list(trip_id) where trip_id is not null;
create index if not exists idx_shopping_list_expense
  on public.shopping_list(expense_id) where expense_id is not null;

-- 2. Finish a trip: the spends, the balance and the items are saved together
--    or not at all. Sending the same trip again changes nothing.
--    p_parts: [{"amount", "category", "note", "jar_id", "item_ids"}], empty for
--    a trip without a spend. Returns the total that was saved.
create or replace function public.finish_shopping(
  p_trip_id uuid,
  p_item_ids uuid[],
  p_parts jsonb,
  p_method text,
  p_day date
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_part jsonb;
  v_amount numeric;
  v_total numeric := 0;
  v_expense_id uuid;
  v_open int;
begin
  -- Two phones finishing at the same time wait for each other here
  perform 1 from public.households where id = h_id for update;
  if not found then
    raise exception 'NO_HOME';
  end if;

  if exists (
    select 1 from public.shopping_list
    where trip_id = p_trip_id and household_id = h_id
  ) then
    select coalesce(sum(amount), 0) into v_total from public.expenses
      where id in (
        select expense_id from public.shopping_list
        where trip_id = p_trip_id and household_id = h_id
      );
    return v_total;
  end if;

  select count(*) into v_open from public.shopping_list
    where id = any (p_item_ids) and household_id = h_id and settled_at is null;
  if v_open = 0 or v_open <> cardinality(p_item_ids) then
    raise exception 'CHANGED';
  end if;

  update public.shopping_list
  set
    trip_id = p_trip_id,
    settled_at = now(),
    is_checked = true,
    checked_at = coalesce(checked_at, now()),
    checked_by = coalesce(checked_by, auth.uid())
  where id = any (p_item_ids) and household_id = h_id;

  for v_part in select * from jsonb_array_elements(p_parts) loop
    v_amount := round((v_part ->> 'amount')::numeric, 2);
    if v_amount is null or v_amount <= 0 then
      raise exception 'BAD_AMOUNT';
    end if;

    insert into public.expenses
      (household_id, jar_id, user_id, amount, category, note, expense_date,
       is_recurring, is_private, payment_method)
    values (
      h_id,
      (select id from public.budget_jars
        where id = nullif(v_part ->> 'jar_id', '')::uuid and household_id = h_id),
      auth.uid(), v_amount, v_part ->> 'category', v_part ->> 'note', p_day,
      false, false, p_method
    )
    returning id into v_expense_id;

    update public.shopping_list
    set expense_id = v_expense_id
    where trip_id = p_trip_id and household_id = h_id
      and id in (select value::uuid from jsonb_array_elements_text(v_part -> 'item_ids'));

    v_total := v_total + v_amount;
  end loop;

  update public.households
  set
    cash_in_hand_balance = cash_in_hand_balance - case when p_method = 'cash' then v_total else 0 end,
    bank_balance = bank_balance - case when p_method = 'bank' then v_total else 0 end
  where id = h_id;

  return v_total;
end;
$$;

-- 3. Undo a trip: removes its spends, returns the money once, and puts the
--    items back into the basket.
create or replace function public.undo_shopping(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_expense_ids uuid[];
  v_cash numeric;
  v_bank numeric;
begin
  perform 1 from public.households where id = h_id for update;

  select array_agg(distinct expense_id) into v_expense_ids
    from public.shopping_list
    where trip_id = p_trip_id and household_id = h_id and expense_id is not null;

  -- Only spends that still exist give money back
  with gone as (
    delete from public.expenses
    where id = any (v_expense_ids) and household_id = h_id
    returning amount, payment_method
  )
  select
    coalesce(sum(amount) filter (where payment_method = 'cash'), 0),
    coalesce(sum(amount) filter (where payment_method = 'bank'), 0)
  into v_cash, v_bank
  from gone;

  update public.households
  set
    cash_in_hand_balance = cash_in_hand_balance + v_cash,
    bank_balance = bank_balance + v_bank
  where id = h_id;

  update public.shopping_list
  set trip_id = null, settled_at = null, expense_id = null
  where trip_id = p_trip_id and household_id = h_id;
end;
$$;

-- 4. Send to someone: moves items from the Shopping List to a Bring Home list.
create or replace function public.send_shopping_items(
  p_request_id uuid,
  p_item_ids uuid[],
  p_assigned_to uuid,
  p_title text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.current_user_household_id();
  v_open int;
begin
  perform 1 from public.households where id = h_id for update;
  if not found then
    raise exception 'NO_HOME';
  end if;

  if exists (
    select 1 from public.market_requests
    where id = p_request_id and household_id = h_id
  ) then
    return;
  end if;

  if p_assigned_to is not null and not exists (
    select 1 from public.profiles
    where id = p_assigned_to and household_id = h_id
  ) then
    raise exception 'NOT_FAMILY';
  end if;

  select count(*) into v_open from public.shopping_list
    where id = any (p_item_ids) and household_id = h_id and settled_at is null;
  if v_open = 0 or v_open <> cardinality(p_item_ids) then
    raise exception 'CHANGED';
  end if;

  insert into public.market_requests
    (id, household_id, created_by, assigned_to, title, status, payment_method)
  values (p_request_id, h_id, auth.uid(), p_assigned_to, p_title, 'open', 'bank');

  insert into public.market_request_items
    (request_id, item_name, quantity_label, category, is_bought)
  select p_request_id, item_name, coalesce(quantity_label, '1 Pack'),
    coalesce(category, 'Other Items'), false
  from public.shopping_list
  where id = any (p_item_ids) and household_id = h_id;

  delete from public.shopping_list
  where id = any (p_item_ids) and household_id = h_id;
end;
$$;

revoke execute on function public.finish_shopping(uuid, uuid[], jsonb, text, date) from public, anon;
revoke execute on function public.undo_shopping(uuid) from public, anon;
revoke execute on function public.send_shopping_items(uuid, uuid[], uuid, text) from public, anon;
grant execute on function public.finish_shopping(uuid, uuid[], jsonb, text, date) to authenticated;
grant execute on function public.undo_shopping(uuid) to authenticated;
grant execute on function public.send_shopping_items(uuid, uuid[], uuid, text) to authenticated;

-- 5. Ticks show on the other phones right away
do $$
begin
  alter publication supabase_realtime add table public.shopping_list;
exception
  when duplicate_object then null;
end $$;
