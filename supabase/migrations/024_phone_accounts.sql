-- ============================================================================
-- Spendli Database Migration 024: Accounts made with a phone number
-- Run after 023. Safe to run again.
--
-- Such an account has no email. Admins see "Phone ending 3210" in its place,
-- because they never see whole phone numbers.
-- ============================================================================

create or replace view private.people as
select
  p.id,
  p.full_name as name,
  coalesce(
    nullif(u.email::text, ''),
    'Phone ending ' || right(nullif(u.phone::text, ''), 4),
    'No email'
  ) as email,
  p.household_id,
  h.name as family,
  p.created_at as joined,
  greatest(u.last_sign_in_at, v.last_at) as last_active,
  coalesce(u.banned_until > now(), false) as blocked,
  coalesce(v.seconds, 0)::int as seconds,
  coalesce(v.visits, 0)::int as visits,
  v.device,
  v.system,
  v.browser,
  v.country,
  coalesce(v.installed, false) as installed,
  exists (
    select 1 from public.push_subscriptions s where s.user_id = p.id
  ) as alerts,
  -- Only yes or no
  exists (select 1 from public.expenses e where e.user_id = p.id) as has_spend
from public.profiles p
join auth.users u on u.id = p.id
left join public.households h on h.id = p.household_id
left join lateral (
  select
    max(a.last_at) as last_at,
    sum(a.seconds) filter (where a.started_at > now() - interval '30 days') as seconds,
    count(*) filter (where a.started_at > now() - interval '30 days') as visits,
    (array_agg(a.device order by a.last_at desc))[1] as device,
    (array_agg(a.system order by a.last_at desc))[1] as system,
    (array_agg(a.browser order by a.last_at desc))[1] as browser,
    (array_agg(a.country order by a.last_at desc))[1] as country,
    bool_or(a.installed) as installed
  from public.app_visits a
  where a.user_id = p.id
) v on true
where not exists (select 1 from public.admins x where x.user_id = p.id);

revoke all on private.people from public, anon, authenticated;

-- A password email needs an email address
create or replace function public.admin_password_email(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  perform private.check_admin();
  select nullif(u.email::text, '') into v_email
  from private.people p
  join auth.users u on u.id = p.id
  where p.id = p_user_id;
  if v_email is null then
    raise exception 'USER_NOT_FOUND';
  end if;
  perform private.note_admin('password_email', v_email);
  return v_email;
end;
$$;

revoke execute on function public.admin_password_email(uuid) from public, anon;
grant execute on function public.admin_password_email(uuid) to authenticated;
