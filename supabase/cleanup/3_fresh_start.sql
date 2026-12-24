-- ============================================================================
-- FRESH START: deletes every user, every family and all their records.
-- THIS CANNOT BE UNDONE. Take a backup first if you may need anything.
--
-- What stays: the app's tables and rules, and the admin login (so you can
-- still open the admin page). Even the admin's own family and records go.
--
-- 1. Change NO to YES in the line with v_sure below.
-- 2. Paste all of this in Supabase > SQL Editor and press Run.
-- 3. Photos are not deleted by this. Open Supabase > Storage and empty the
--    "receipts" and "avatars" buckets.
--
-- If anything goes wrong, nothing at all is deleted.
-- ============================================================================

do $$
declare
  v_sure text := 'NO';
begin
  if v_sure <> 'YES' then
    raise exception 'Change NO to YES first. Nothing was deleted.';
  end if;

  -- Families, with their spends, budgets, bills, lists, udhaar and the rest
  delete from public.households where true;

  -- Every account that is not an admin, with its profile
  delete from auth.users u
  where not exists (select 1 from public.admins a where a.user_id = u.id);

  -- Admin page numbers, error notes, announcements and history
  delete from public.app_visits where true;
  delete from public.app_page_days where true;
  delete from public.app_errors where true;
  delete from public.app_counts where true;
  delete from public.announcements where true;
  delete from public.admin_log where true;
end $$;

-- What is left. Only "accounts", "admins" and "profiles" should be listed,
-- all with the same number: your admin login.
select 'accounts' as what, count(*) as how_many from auth.users
union all
select * from (
  select t.table_name::text,
    (xpath('/row/n/text()', query_to_xml(
      format('select count(*) as n from public.%I', t.table_name),
      false, true, '')))[1]::text::bigint as n
  from information_schema.tables t
  where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
) x
where n > 0;
