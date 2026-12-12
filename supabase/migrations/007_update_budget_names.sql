-- Spendli: Update Default Monthly Budget Categories
-- Safe & idempotent: updates existing households' budget_jars and create_household_with_defaults()
-- Changes:
--   "Kitchen & Groceries" -> "Groceries"
--   "Bills & Rent"        -> "Bills" + "Rent"
--   "Kids & School"       -> "School Fees"
--   "Home Help & Daily"   -> "Maid"
--   Adds "Others" if not already present

-- 1. Rename existing jars in place so existing expense links (jar_id) are preserved
update public.budget_jars
set name = 'Groceries'
where lower(trim(name)) = 'kitchen & groceries';

update public.budget_jars
set name = 'School Fees'
where lower(trim(name)) = 'kids & school';

update public.budget_jars
set name = 'Maid'
where lower(trim(name)) = 'home help & daily';

-- 2. Split "Bills & Rent" into "Bills" (approx 35% of combined limit) and "Rent" (approx 65% of combined limit)
do $$
declare
  rec record;
  new_rent_jar_id uuid;
  bills_limit numeric;
  rent_limit numeric;
begin
  for rec in
    select id, household_id, monthly_limit
    from public.budget_jars
    where lower(trim(name)) = 'bills & rent'
  loop
    bills_limit := round(coalesce(rec.monthly_limit, 0) * 0.35, 0);
    rent_limit := greatest(coalesce(rec.monthly_limit, 0) - bills_limit, 0);

    -- Rename existing jar to "Bills" if household doesn't already have "Bills"
    if not exists (
      select 1 from public.budget_jars
      where household_id = rec.household_id and lower(trim(name)) = 'bills'
    ) then
      update public.budget_jars
      set name = 'Bills',
          monthly_limit = bills_limit
      where id = rec.id;
    end if;

    -- Create "Rent" jar if household doesn't already have "Rent"
    if not exists (
      select 1 from public.budget_jars
      where household_id = rec.household_id and lower(trim(name)) = 'rent'
    ) then
      insert into public.budget_jars (household_id, name, icon, monthly_limit)
      values (rec.household_id, 'Rent', 'home', rent_limit)
      returning id into new_rent_jar_id;

      -- Re-link any existing rent expenses from the old jar to the new "Rent" jar
      update public.expenses
      set jar_id = new_rent_jar_id
      where jar_id = rec.id
        and (
          lower(coalesce(category, '')) like '%rent%'
          or lower(coalesce(note, '')) like '%rent%'
        );
    end if;
  end loop;
end $$;

-- 3. Add "Others" budget for every existing household if not already present
insert into public.budget_jars (household_id, name, icon, monthly_limit)
select
  h.id,
  'Others',
  'wallet',
  round(coalesce(h.monthly_budget_limit, 0) * 0.03, 0)
from public.households h
where not exists (
  select 1 from public.budget_jars j
  where j.household_id = h.id
    and lower(trim(j.name)) in ('others', 'other')
);

-- 4. Update create_household_with_defaults() for future new households
create or replace function public.create_household_with_defaults(
  household_name text,
  budget_limit numeric default 35000
)
returns public.households
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  clean_name text := trim(coalesce(household_name, ''));
  new_household public.households;
begin
  if uid is null then
    raise exception 'Please sign in first.';
  end if;

  if char_length(clean_name) = 0 then
    raise exception 'Please enter a family home name.';
  end if;

  insert into public.profiles (id, full_name)
  values (uid, 'Family Member')
  on conflict (id) do nothing;

  insert into public.households (name, invite_code, monthly_budget_limit, created_by)
  values (clean_name, public.generate_invite_code(), greatest(coalesce(budget_limit, 35000), 0), uid)
  returning * into new_household;

  update public.profiles
  set household_id = new_household.id
  where id = uid;

  insert into public.budget_jars (household_id, name, icon, monthly_limit)
  values
    (new_household.id, 'Groceries', 'shopping-basket', round(new_household.monthly_budget_limit * 0.25, 0)),
    (new_household.id, 'Bills', 'receipt', round(new_household.monthly_budget_limit * 0.12, 0)),
    (new_household.id, 'Rent', 'home', round(new_household.monthly_budget_limit * 0.25, 0)),
    (new_household.id, 'School Fees', 'graduation-cap', round(new_household.monthly_budget_limit * 0.12, 0)),
    (new_household.id, 'Maid', 'sparkles', round(new_household.monthly_budget_limit * 0.10, 0)),
    (new_household.id, 'Medical', 'heart-pulse', round(new_household.monthly_budget_limit * 0.08, 0)),
    (new_household.id, 'Personal Allowance', 'wallet', round(new_household.monthly_budget_limit * 0.05, 0)),
    (new_household.id, 'Others', 'gift', round(new_household.monthly_budget_limit * 0.03, 0));

  return new_household;
end;
$$;
