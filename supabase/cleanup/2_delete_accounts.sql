-- ============================================================================
-- DELETES accounts with everything they added. THIS CANNOT BE UNDONE.
-- Run 1_see_accounts.sql first, and take a backup if you may need the data.
--
-- 1. Change the line with v_who below:
--      array['anita@gmail.com']                    one account
--      array['anita@gmail.com', '+919876543210']   more than one
--      array['EVERYONE']                           all accounts and families
-- 2. Paste all of this in Supabase > SQL Editor and press Run.
--
-- Admin accounts always stay. A family goes when nobody is left in it.
-- If anything goes wrong, nothing at all is deleted.
--
-- Photos are not deleted by this. For EVERYONE, also open Supabase > Storage
-- and empty the "receipts" and "avatars" buckets.
-- ============================================================================

do $$
declare
  v_who text[] := array['PUT THE EMAIL HERE'];
  v_all boolean := v_who = array['EVERYONE'];
  v_ids uuid[];
  v_missing text;
begin
  if not v_all then
    select string_agg(w, ', ') into v_missing
    from unnest(v_who) w
    where not exists (
      select 1 from auth.users u
      where lower(u.email::text) = lower(trim(w))
        or '+' || nullif(u.phone::text, '') = replace(trim(w), ' ', '')
    );
    if v_missing is not null then
      raise exception 'No account found for: %. Nothing was deleted.', v_missing;
    end if;
    if exists (
      select 1 from auth.users u
      join public.admins a on a.user_id = u.id
      where lower(u.email::text) in (select lower(trim(w)) from unnest(v_who) w)
    ) then
      raise exception 'An admin account is in the list. Nothing was deleted.';
    end if;
  end if;

  select coalesce(array_agg(u.id), '{}') into v_ids
  from auth.users u
  where not exists (select 1 from public.admins a where a.user_id = u.id)
    and (
      v_all
      or lower(u.email::text) in (select lower(trim(w)) from unnest(v_who) w)
      or '+' || nullif(u.phone::text, '') in (
        select replace(trim(w), ' ', '') from unnest(v_who) w
      )
    );

  -- Families where nobody would be left. All their records go with them.
  delete from public.households h
  where not exists (
      select 1 from public.profiles p
      where p.household_id = h.id and p.id <> all (v_ids)
    )
    and (
      v_all
      or exists (
        select 1 from public.profiles p
        where p.household_id = h.id and p.id = any (v_ids)
      )
    );

  -- The profile and everything the person added goes with the account
  delete from auth.users where id = any (v_ids);
end $$;

select
  (select count(*) from auth.users) as accounts_left,
  (select count(*) from public.admins) as admins_among_them,
  (select count(*) from public.households) as families_left,
  (select count(*) from public.expenses) as spends_left;
