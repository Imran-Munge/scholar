-- 003_storage_buckets.sql
-- Supabase Storage buckets and RLS policies

insert into storage.buckets (id, name, public, file_size_limit)
values
  ('profile-images', 'profile-images', true, 5242880),
  ('notes', 'notes', true, 26214400),
  ('question-papers', 'question-papers', true, 26214400),
  ('resources', 'resources', true, 26214400),
  ('certificates', 'certificates', true, 10485760),
  ('verification-proofs', 'verification-proofs', false, 10485760),
  ('project-images', 'project-images', true, 10485760)
on conflict (id) do nothing;

-- Public-read academic & profile buckets (authenticated users can upload to their own uid folder)
drop policy if exists "Public read for public buckets" on storage.objects;
create policy "Public read for public buckets"
  on storage.objects for select
  using (bucket_id in ('profile-images', 'notes', 'question-papers', 'resources', 'certificates', 'project-images'));

drop policy if exists "Authenticated upload to own folder" on storage.objects;
create policy "Authenticated upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('profile-images', 'notes', 'question-papers', 'resources', 'certificates', 'verification-proofs', 'project-images')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners delete own storage files" on storage.objects;
create policy "Owners delete own storage files"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('profile-images', 'notes', 'question-papers', 'resources', 'certificates', 'verification-proofs', 'project-images')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Private read for verification-proofs (owner or admin only)
drop policy if exists "Owners or admins read verification proofs" on storage.objects;
create policy "Owners or admins read verification proofs"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'verification-proofs'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );
