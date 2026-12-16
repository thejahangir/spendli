-- ============================================================================
-- Spendli Database Migration 021: Deleting an announcement
-- Run after 020. Safe to run again.
--
-- Takes a message away for good: from the app and from the admin page. The
-- admin record still shows who deleted it and what its title was.
-- ============================================================================

create or replace function public.admin_delete_announcement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
begin
  perform private.check_admin();
  delete from public.announcements where id = p_id returning title into v_title;
  if v_title is not null then
    perform private.note_admin('announce_delete', v_title);
  end if;
end;
$$;

revoke execute on function public.admin_delete_announcement(uuid) from public, anon;
grant execute on function public.admin_delete_announcement(uuid) to authenticated;

notify pgrst, 'reload schema';
