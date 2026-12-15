-- ============================================================================
-- Spendli Database Migration 014: Family
-- People ask before they join, family heads decide who comes and goes, and
-- nobody can get into a family in any other way. Safe to run more than once.
-- ============================================================================

-- 1. New details of a family member
alter table public.profiles
  add column if not exists nickname text,
  add column if not exists is_head boolean not null default false,
  add column if not exists joined_at timestamptz;

-- 2. People waiting for a yes
create table if not exists public.join_requests (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  household_name text not null,
  full_name text not null,
  status text not null default 'waiting' check (status in ('waiting', 'declined')),
  created_at timestamptz not null default now()
);

create index if not exists idx_join_requests_household
  on public.join_requests(household_id);

alter table public.join_requests enable row level security;

drop policy if exists "join_requests_select" on public.join_requests;
create policy "join_requests_select"
  on public.join_requests for select
  using (
    user_id = auth.uid()
    or household_id = public.current_user_household_id()
  );

-- Asking and answering only work through the functions below
drop policy if exists "join_requests_delete_own" on public.join_requests;
create policy "join_requests_delete_own"
  on public.join_requests for delete
  using (user_id = auth.uid());

-- 3. Nobody can put themselves into a family, or make themselves its head, by
--    changing their own row. This function must stay "security invoker": only
--    then does current_user tell a direct change from one of our functions.
create or replace function public.guard_family_member()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.household_id is not null or new.is_head then
        raise exception 'NOT_ALLOWED';
      end if;
    elsif new.household_id is distinct from old.household_id
      or new.is_head is distinct from old.is_head
      or new.joined_at is distinct from old.joined_at
    then
      raise exception 'NOT_ALLOWED';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and new.household_id is distinct from old.household_id then
    new.nickname := null;
    new.joined_at := case when new.household_id is null then null else now() end;
    -- The first person in a family is its head
    new.is_head := new.household_id is not null and not exists (
      select 1 from public.profiles
      where household_id = new.household_id and is_head and id <> new.id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists guard_family_member on public.profiles;
create trigger guard_family_member
  before insert or update on public.profiles
  for each row execute function public.guard_family_member();

create or replace function public.guard_family_home()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.invite_code is distinct from old.invite_code
    or new.created_by is distinct from old.created_by
  ) then
    raise exception 'NOT_ALLOWED';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_family_home on public.households;
create trigger guard_family_home
  before update on public.households
  for each row execute function public.guard_family_home();

-- Who made the home could still read it after leaving
drop policy if exists "households_select_member" on public.households;
create policy "households_select_member"
  on public.households for select
  using (id = public.current_user_household_id());

-- 4. After someone joins or leaves
create or replace function public.after_family_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if new.household_id is not distinct from old.household_id then
      return null;
    end if;
    delete from public.join_requests where user_id = new.id;
    -- Their phone must not get alerts of the old family
    if to_regclass('public.push_subscriptions') is not null then
      delete from public.push_subscriptions where user_id = new.id;
    end if;
  end if;

  -- A family always has a head: the person who is in it the longest
  if old.household_id is not null and not exists (
    select 1 from public.profiles
    where household_id = old.household_id and is_head
  ) then
    update public.profiles set is_head = true
    where id = (
      select id from public.profiles
      where household_id = old.household_id
      order by joined_at nulls first, created_at, id
      limit 1
    );
  end if;
  return null;
end;
$$;

drop trigger if exists after_family_change on public.profiles;
create trigger after_family_change
  after update or delete on public.profiles
  for each row execute function public.after_family_change();

-- 5. Fill in the families of today
update public.profiles p
set joined_at = greatest(p.created_at, h.created_at)
from public.households h
where h.id = p.household_id and p.joined_at is null;

-- Who made the home, or else who joined first
update public.profiles p
set is_head = true
where p.id in (
  select distinct on (m.household_id) m.id
  from public.profiles m
  join public.households h on h.id = m.household_id
  where not exists (
    select 1 from public.profiles x
    where x.household_id = m.household_id and x.is_head
  )
  order by m.household_id, (m.id = h.created_by) desc nulls last, m.joined_at, m.id
);

-- 6. Only a family head may go on. Returns the family.
create or replace function public.require_family_head()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid;
begin
  select household_id into h_id from public.profiles
    where id = auth.uid() and household_id is not null and is_head;
  if h_id is null then
    raise exception 'NOT_HEAD';
  end if;
  -- Two heads deciding at the same time wait for each other here
  perform 1 from public.households where id = h_id for update;
  return h_id;
end;
$$;

-- 7. Ask to join with the family code. Returns the name of the family.
create or replace function public.ask_to_join(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_home public.households%rowtype;
begin
  if auth.uid() is null then
    raise exception 'NOT_SIGNED_IN';
  end if;
  insert into public.profiles (id, full_name)
  values (auth.uid(), 'Family Member')
  on conflict (id) do nothing;

  if public.current_user_household_id() is not null then
    raise exception 'IN_FAMILY';
  end if;
  select * into v_home from public.households
    where invite_code = upper(trim(coalesce(p_code, '')));
  if not found then
    raise exception 'BAD_CODE';
  end if;

  insert into public.join_requests (user_id, household_id, household_name, full_name)
  select auth.uid(), v_home.id, v_home.name, full_name
    from public.profiles where id = auth.uid()
  on conflict (user_id) do update set
    household_id = excluded.household_id,
    household_name = excluded.household_name,
    full_name = excluded.full_name,
    status = 'waiting',
    created_at = now();
  return v_home.name;
end;
$$;

-- Older phones still call this one. It asks now, instead of joining at once.
create or replace function public.join_household_by_code(code text)
returns public.households
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ask_to_join(code);
  return null;
end;
$$;

-- 8. Say yes or no. False means the request is not there any more.
create or replace function public.answer_join(p_user_id uuid, p_allow boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.require_family_head();
begin
  perform 1 from public.join_requests
    where user_id = p_user_id and household_id = h_id and status = 'waiting'
    for update;
  if not found then
    return false;
  end if;

  if not p_allow then
    update public.join_requests set status = 'declined' where user_id = p_user_id;
    return true;
  end if;

  -- The request is cleared when they join
  update public.profiles set household_id = h_id
    where id = p_user_id and household_id is null;
  return found;
end;
$$;

-- 9. A new code. The old one stops working, and so do requests made with it.
create or replace function public.new_family_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.require_family_head();
  v_code text := public.generate_invite_code();
begin
  update public.households set invite_code = v_code where id = h_id;
  delete from public.join_requests where household_id = h_id;
  return v_code;
end;
$$;

-- 10. Family heads. Who made the home stays head until they decide otherwise.
create or replace function public.set_family_head(p_user_id uuid, p_head boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.require_family_head();
begin
  if not p_head then
    if p_user_id <> auth.uid() and exists (
      select 1 from public.households where id = h_id and created_by = p_user_id
    ) then
      raise exception 'MADE_HOME';
    end if;
    if not exists (
      select 1 from public.profiles
      where household_id = h_id and is_head and id <> p_user_id
    ) then
      raise exception 'LAST_HEAD';
    end if;
  end if;
  update public.profiles set is_head = p_head
    where id = p_user_id and household_id = h_id;
  if not found then
    raise exception 'NOT_FAMILY';
  end if;
end;
$$;

-- 11. Remove someone. The family gets a new code at the same time.
create or replace function public.remove_household_member(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid := public.require_family_head();
  v_head boolean;
begin
  select is_head into v_head from public.profiles
    where id = target_user_id and household_id = h_id;
  if not found then
    raise exception 'NOT_FAMILY';
  end if;
  if v_head then
    raise exception 'IS_HEAD';
  end if;
  update public.profiles set household_id = null where id = target_user_id;
  perform public.new_family_code();
end;
$$;

-- 12. Leave the family. Everything that was added stays.
create or replace function public.leave_family()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform 1 from public.households
    where id = public.current_user_household_id() for update;
  update public.profiles set household_id = null where id = auth.uid();
end;
$$;

-- 13. What the family calls someone. Empty goes back to the real name.
create or replace function public.set_nickname(p_user_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set nickname = nullif(left(trim(coalesce(p_name, '')), 40), '')
  where id = p_user_id and household_id = public.current_user_household_id();
  if not found then
    raise exception 'NOT_FAMILY';
  end if;
end;
$$;

revoke execute on function public.after_family_change() from public, anon, authenticated;
revoke execute on function public.require_family_head() from public, anon, authenticated;
revoke execute on function public.generate_invite_code() from public, anon, authenticated;
revoke execute on function public.ask_to_join(text) from public, anon;
revoke execute on function public.join_household_by_code(text) from public, anon;
revoke execute on function public.answer_join(uuid, boolean) from public, anon;
revoke execute on function public.new_family_code() from public, anon;
revoke execute on function public.set_family_head(uuid, boolean) from public, anon;
revoke execute on function public.remove_household_member(uuid) from public, anon;
revoke execute on function public.leave_family() from public, anon;
revoke execute on function public.set_nickname(uuid, text) from public, anon;
grant execute on function public.ask_to_join(text) to authenticated;
grant execute on function public.join_household_by_code(text) to authenticated;
grant execute on function public.answer_join(uuid, boolean) to authenticated;
grant execute on function public.new_family_code() to authenticated;
grant execute on function public.set_family_head(uuid, boolean) to authenticated;
grant execute on function public.remove_household_member(uuid) to authenticated;
grant execute on function public.leave_family() to authenticated;
grant execute on function public.set_nickname(uuid, text) to authenticated;

-- 14. A request shows up on the phones of the family right away
do $$
begin
  alter publication supabase_realtime add table public.join_requests;
exception
  when duplicate_object then null;
end $$;
