-- Fix note moderation updates failing in the storage metadata guard.
-- CURRENT_USER is a PostgreSQL special expression, not pg_catalog.current_user.
create or replace function public.prevent_education_storage_metadata_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request_role text := coalesce(
    auth.jwt() ->> 'role',
    nullif(current_setting('role', true), 'none'),
    ''
  );
begin
  if v_request_role <> 'service_role'
     and current_setting('app.storage_metadata_update', true) is distinct from 'on'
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
