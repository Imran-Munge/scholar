-- 009_profile_storage_and_messaging_privacy.sql
-- Keep private contact details and certificate files private without hiding
-- the public profile fields used by community, guidance, and project pages.

-- Email is only available through Supabase Auth to the account owner.
revoke select on table public.profiles from public, anon, authenticated;
grant select (
  id, name, username, role, college_id, branch_id, semester_id,
  headline, bio, avatar_path, avatar_url, github_url, linkedin_url,
  portfolio_url, points, is_verified, created_at, updated_at,
  board_id, course_id, year_id
) on table public.profiles to authenticated;

-- Keep the existing public portfolio metadata, but never expose certificate rows
-- or file paths to other signed-in users.
drop policy if exists "Certificates readable by authenticated" on public.certificates;
drop policy if exists "Users manage own certificates" on public.certificates;
drop policy if exists "Users delete own certificates" on public.certificates;
create policy "Owners and admins view certificates" on public.certificates
  for select to authenticated
  using (auth.uid() = user_id or public.is_admin());
create policy "Users upload own certificates" on public.certificates
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy "Owners and admins delete certificates" on public.certificates
  for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- Certificates must be stored in a private bucket. Access is through short-lived
-- signed URLs generated after the owner/admin storage policy is checked.
update storage.buckets
set public = false
where id = 'certificates';

drop policy if exists "Public read for public buckets" on storage.objects;
create policy "Public read for public buckets"
  on storage.objects for select
  using (bucket_id in ('profile-images', 'notes', 'question-papers', 'resources', 'project-images'));

drop policy if exists "Owners or admins read certificate files" on storage.objects;
create policy "Owners or admins read certificate files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'certificates'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

-- The client currently does not implement read receipts. Remove the broad
-- participant UPDATE policy instead of allowing either participant to rewrite
-- message content, sender, or conversation ownership.
drop policy if exists "Recipients mark messages read" on public.messages;
