-- ============================================================================
-- Spendli Database Migration 004: Add Phone Number to Profiles for WhatsApp
-- ============================================================================

alter table public.profiles
  add column if not exists phone_number text;

-- Update handle_new_user trigger so signup metadata phone_number is stored
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  derived_name text;
  derived_phone text;
begin
  derived_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Family Member'
  );

  derived_phone := nullif(trim(new.raw_user_meta_data ->> 'phone_number'), '');

  insert into public.profiles (id, full_name, avatar_url, phone_number)
  values (
    new.id,
    derived_name,
    new.raw_user_meta_data ->> 'avatar_url',
    derived_phone
  )
  on conflict (id) do update
  set
    phone_number = coalesce(public.profiles.phone_number, excluded.phone_number);

  return new;
end;
$$;
