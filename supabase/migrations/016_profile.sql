-- ============================================================================
-- Spendli Database Migration 016: My Profile
-- Run after 015. Safe to run again.
-- ============================================================================

-- 1. The kinds of alerts a person does not want on their phone
alter table public.profiles
  add column if not exists alerts_off text[] not null default '{}';

alter table public.profiles drop constraint if exists profiles_alerts_off_known;
alter table public.profiles add constraint profiles_alerts_off_known
  check (alerts_off <@ array['spends', 'bills', 'shopping', 'market']);

-- 2. A phone gets alerts only for the person who uses Spendli on it now
create or replace function public.claim_phone(p_endpoint text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.push_subscriptions
  where endpoint = p_endpoint
    and auth.uid() is not null
    and user_id <> auth.uid();
$$;

revoke execute on function public.claim_phone(text) from public, anon;
grant execute on function public.claim_phone(text) to authenticated;
