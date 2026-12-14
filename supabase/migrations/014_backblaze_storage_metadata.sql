-- Provider-aware storage metadata for educational files.
-- Existing Supabase-backed rows remain valid and default to the "supabase" provider.

do $migration$
begin
  if not exists (
    select 1 from pg_type typ
    join pg_namespace ns on ns.oid = typ.typnamespace
    where ns.nspname = 'public' and typ.typname = 'storage_provider'
  ) then
    create type public.storage_provider as enum ('supabase', 'backblaze');
  end if;

  if not exists (
    select 1 from pg_type typ
    join pg_namespace ns on ns.oid = typ.typnamespace
    where ns.nspname = 'public' and typ.typname = 'storage_upload_status'
  ) then
    create type public.storage_upload_status as enum (
      'PENDING', 'UPLOADED', 'VERIFIED', 'FAILED', 'DELETED'
    );
  end if;
end;
$migration$;

create table if not exists public.storage_files (
  id uuid primary key default gen_random_uuid(),
  provider public.storage_provider not null,
  bucket_name text,
  object_key text,
  original_filename text not null,
  mime_type text,
  file_size bigint,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  related_content_type text,
  related_content_id uuid,
  category text not null check (category in ('notes', 'question-papers', 'unit-papers', 'resources', 'project-images')),
  upload_status public.storage_upload_status not null default 'PENDING',
  moderation_status text not null default 'pending'
    check (moderation_status in ('pending', 'approved', 'rejected', 'hidden')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (provider, object_key)
);

create index if not exists idx_storage_files_owner_status
  on public.storage_files(uploaded_by, upload_status, created_at desc);
create index if not exists idx_storage_files_provider_status
  on public.storage_files(provider, upload_status, created_at desc);
create index if not exists idx_storage_files_related
  on public.storage_files(related_content_type, related_content_id);
create index if not exists idx_storage_files_category
  on public.storage_files(category, created_at desc);

alter table public.storage_files enable row level security;

drop policy if exists "Users read own or moderated storage metadata" on public.storage_files;
create policy "Users read own or moderated storage metadata"
  on public.storage_files for select to authenticated
  using (
    uploaded_by = public.current_profile_id()
    or public.has_permission('admin.content.view')
  );

revoke all on public.storage_files from public, anon;
revoke insert, update, delete on public.storage_files from authenticated;
grant select on public.storage_files to authenticated;

create trigger trg_storage_files_updated_at
  before update on public.storage_files
  for each row execute function public.set_updated_at();

alter table public.notes
  add column if not exists file_provider public.storage_provider not null default 'supabase',
  add column if not exists file_object_key text,
  add column if not exists storage_file_id uuid references public.storage_files(id) on delete set null;
alter table public.question_papers
  add column if not exists file_provider public.storage_provider not null default 'supabase',
  add column if not exists file_object_key text,
  add column if not exists storage_file_id uuid references public.storage_files(id) on delete set null;
alter table public.unit_papers
  add column if not exists file_provider public.storage_provider not null default 'supabase',
  add column if not exists file_object_key text,
  add column if not exists storage_file_id uuid references public.storage_files(id) on delete set null;
alter table public.resources
  add column if not exists file_provider public.storage_provider not null default 'supabase',
  add column if not exists file_object_key text,
  add column if not exists storage_file_id uuid references public.storage_files(id) on delete set null,
  add column if not exists file_name text,
  add column if not exists file_size bigint;

create or replace function public.prevent_education_storage_metadata_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if pg_catalog.current_user <> 'service_role'
     and pg_catalog.current_setting('app.storage_metadata_update', true) is distinct from 'on'
     and (
       new.file_provider is distinct from old.file_provider
       or new.file_object_key is distinct from old.file_object_key
       or new.storage_file_id is distinct from old.storage_file_id
     ) then
    raise exception 'Storage provider metadata can only be changed by an authorized storage operation.'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_notes_storage_metadata_lock on public.notes;
create trigger trg_notes_storage_metadata_lock
  before update on public.notes
  for each row execute function public.prevent_education_storage_metadata_changes();
drop trigger if exists trg_question_papers_storage_metadata_lock on public.question_papers;
create trigger trg_question_papers_storage_metadata_lock
  before update on public.question_papers
  for each row execute function public.prevent_education_storage_metadata_changes();
drop trigger if exists trg_unit_papers_storage_metadata_lock on public.unit_papers;
create trigger trg_unit_papers_storage_metadata_lock
  before update on public.unit_papers
  for each row execute function public.prevent_education_storage_metadata_changes();
drop trigger if exists trg_resources_storage_metadata_lock on public.resources;
create trigger trg_resources_storage_metadata_lock
  before update on public.resources
  for each row execute function public.prevent_education_storage_metadata_changes();

create or replace function public.storage_inventory_summary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select case
    when not public.has_permission('admin.content.view') then
      pg_catalog.to_jsonb('{}'::text)
    else jsonb_build_object(
      'total_files', (select count(*) from public.storage_files),
      'total_size_bytes', (select coalesce(sum(file_size), 0) from public.storage_files),
      'by_provider', (
        select coalesce(jsonb_object_agg(provider::text, provider_count), '{}'::jsonb)
        from (
          select provider, count(*) provider_count
          from public.storage_files group by provider
        ) provider_counts
      ),
      'by_status', (
        select coalesce(jsonb_object_agg(upload_status::text, status_count), '{}'::jsonb)
        from (
          select upload_status, count(*) status_count
          from public.storage_files group by upload_status
        ) status_counts
      )
    )
  end;
$function$;

revoke all on function public.storage_inventory_summary() from public, anon;
grant execute on function public.storage_inventory_summary() to authenticated;
