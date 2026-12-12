-- ============================================================================
-- Spendli Database Migration 005: Profile Avatars Storage & Member Removal RPC
-- ============================================================================

-- 1. Public storage bucket for user profile photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  3145728, -- 3 MB max per profile photo
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 2. Secure RPC to remove a family member from the caller's household
create or replace function public.remove_household_member(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_household uuid := public.current_user_household_id();
  target_household uuid;
begin
  if auth.uid() is null then
    raise exception 'Please sign in first.';
  end if;

  if caller_household is null then
    raise exception 'You do not belong to a family home.';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'You cannot remove yourself from here.';
  end if;

  select household_id into target_household
  from public.profiles
  where id = target_user_id;

  if target_household is distinct from caller_household then
    raise exception 'That person is not in your family home.';
  end if;

  update public.profiles
  set household_id = null
  where id = target_user_id;
end;
$$;

grant execute on function public.remove_household_member(uuid) to authenticated;
