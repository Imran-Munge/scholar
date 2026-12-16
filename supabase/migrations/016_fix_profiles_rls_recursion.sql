-- Fix recursive RLS evaluation on public.profiles.
--
-- The original profile UPDATE policy queried public.profiles from its own
-- WITH CHECK expression to compare role/is_verified. Since RLS is enabled on
-- that table, PostgreSQL recursively evaluated the same policy (42P17).
--
-- Read the actor's protected values inside a narrowly scoped SECURITY DEFINER
-- helper, which bypasses table RLS while still enforcing the identity mapping.
create or replace function public.can_update_profile(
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

revoke all on function public.can_update_profile(uuid, public.user_role, boolean)
  from public, anon;
grant execute on function public.can_update_profile(uuid, public.user_role, boolean)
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
    public.can_update_profile(id, role, is_verified)
  );
