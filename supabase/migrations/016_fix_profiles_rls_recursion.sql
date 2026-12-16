-- Fix recursive RLS evaluation on public.profiles without exposing a
-- SECURITY DEFINER helper through the PostgREST-exposed public schema.
--
-- The original UPDATE policy queried public.profiles from its own WITH CHECK
-- expression, causing PostgreSQL to recursively evaluate the same policy
-- (SQLSTATE 42P17). The narrowly scoped helper lives in a non-exposed schema
-- and preserves the existing role and verification checks.

create schema if not exists private authorization postgres;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.can_update_profile(
  p_profile_id uuid,
  p_new_role public.user_role,
  p_new_is_verified boolean
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles actor
    where actor.id = public.current_profile_id()
      and (
        actor.role = 'admin'
        or (
          actor.id = p_profile_id
          and actor.role = p_new_role
          and actor.is_verified = p_new_is_verified
        )
      )
  );
$function$;

revoke all on function private.can_update_profile(uuid, public.user_role, boolean)
  from public, anon;
grant execute on function private.can_update_profile(uuid, public.user_role, boolean)
  to authenticated;

drop policy if exists "Users update own profile without escalating role"
  on public.profiles;

create policy "Users update own profile without escalating role"
  on public.profiles
  for update
  to authenticated
  using (
    id = (select public.current_profile_id())
    or public.is_admin()
  )
  with check (
    private.can_update_profile(id, role, is_verified)
    and (select public.current_profile_id()) is not null
  );
