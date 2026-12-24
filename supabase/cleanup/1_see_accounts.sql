-- ============================================================================
-- Shows every account and what it has. Changes nothing.
-- Paste all of this in Supabase > SQL Editor and press Run.
-- ============================================================================

select
  coalesce(nullif(u.email::text, ''), '+' || nullif(u.phone::text, '')) as login,
  p.full_name as name,
  h.name as family,
  (select count(*) from public.expenses e where e.user_id = u.id) as spends,
  u.created_at::date as joined,
  u.last_sign_in_at::date as last_login,
  exists (select 1 from public.admins a where a.user_id = u.id) as is_admin
from auth.users u
left join public.profiles p on p.id = u.id
left join public.households h on h.id = p.household_id
order by h.name nulls last, u.created_at;
