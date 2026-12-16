-- ============================================================================
-- Spendli Database Migration 017: Private bill photos and deleting an account
-- Run after 016. Safe to run again.
-- ============================================================================

-- 1. Bill photos are kept under <household_id>/<user_id>/<filename>.
-- The family sees a photo only with a spend that is not private. Before this,
-- the photo of a private spend could be opened by everyone in the family.
drop policy if exists "receipts_select_household" on storage.objects;
create policy "receipts_select_household"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and (
      (storage.foldername(objects.name))[2] = auth.uid()::text
      or (
        (storage.foldername(objects.name))[1] = public.current_user_household_id()::text
        and exists (
          select 1 from public.expenses e
          where e.receipt_url = objects.name
            and not e.is_private
            -- A spend of someone else cannot be used to open the photo
            and e.user_id::text = (storage.foldername(objects.name))[2]
        )
      )
    )
  );

create index if not exists expenses_receipt_url_idx
  on public.expenses (receipt_url) where receipt_url is not null;

-- Your own photos can be deleted, also those of a family you have left
drop policy if exists "receipts_delete_own" on storage.objects;
create policy "receipts_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(objects.name))[2] = auth.uid()::text
  );

-- 2. Delete my account, with everything I added. The photos are deleted by the
-- app before this. With p_check nothing is deleted: it only tells the app that
-- this function is here.
create or replace function public.delete_my_account(p_check boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_home uuid;
begin
  if v_me is null then
    raise exception 'NOT_SIGNED_IN';
  end if;
  if p_check then
    return;
  end if;

  select household_id into v_home from public.profiles where id = v_me;
  if v_home is not null then
    -- Two people leaving at the same time wait for each other here
    perform 1 from public.households where id = v_home for update;
    -- The last one out: nobody is left to see the family's records
    if not exists (
      select 1 from public.profiles where household_id = v_home and id <> v_me
    ) then
      delete from public.households where id = v_home;
    end if;
  end if;

  -- The profile goes with it, and so does all that belongs to the profile
  delete from auth.users where id = v_me;
end;
$$;

revoke execute on function public.delete_my_account(boolean) from public, anon;
grant execute on function public.delete_my_account(boolean) to authenticated;
