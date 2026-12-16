-- ============================================================================
-- Spendli Database Migration 020: Announcements as phone alerts
-- Run after 019. Safe to run again.
--
-- Gives a logged-in admin the phones that have alerts on, so that an
-- announcement can be sent to them. Only the addresses for sending alerts:
-- no names, no families and nothing that people have added.
-- ============================================================================

-- 500 at a time, starting after the last one that was given
create or replace function public.admin_phones(
  p_after uuid default '00000000-0000-0000-0000-000000000000'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform private.check_admin();
  return coalesce((
    select jsonb_agg(to_jsonb(s) order by s.id)
    from (
      select id, endpoint, subscription
      from public.push_subscriptions
      where id > p_after
      order by id
      limit 500
    ) s
  ), '[]');
end;
$$;

-- Phones that told us they do not take alerts any more
create or replace function public.admin_forget_phones(p_endpoints text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform private.check_admin();
  delete from public.push_subscriptions where endpoint = any (p_endpoints);
end;
$$;

revoke execute on function public.admin_phones(uuid) from public, anon;
revoke execute on function public.admin_forget_phones(text[]) from public, anon;
grant execute on function public.admin_phones(uuid) to authenticated;
grant execute on function public.admin_forget_phones(text[]) to authenticated;

notify pgrst, 'reload schema';
