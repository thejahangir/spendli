-- ============================================================================
-- Spendli Database Migration 002: Storage Bucket & Policies for Receipt Bills
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  5242880, -- 5 MB max per bill photo
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Path convention: <household_id>/<user_id>/<filename>
-- Only members of the same household can view receipts; only the uploader can insert/delete their own folder.

drop policy if exists "receipts_select_household" on storage.objects;
create policy "receipts_select_household"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = public.current_user_household_id()::text
  );

drop policy if exists "receipts_insert_own_household" on storage.objects;
create policy "receipts_insert_own_household"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = public.current_user_household_id()::text
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "receipts_delete_own" on storage.objects;
create policy "receipts_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = public.current_user_household_id()::text
    and (storage.foldername(name))[2] = auth.uid()::text
  );
