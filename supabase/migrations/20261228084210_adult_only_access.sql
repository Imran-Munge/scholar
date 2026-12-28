-- Backbench adult-only access gate.
-- Date of birth is self-declared; this is an eligibility gate, not identity verification.

alter table public.profiles
  add column if not exists date_of_birth date;

comment on column public.profiles.date_of_birth is
  'Self-declared date of birth used only to enforce the Backbench 18+ access policy.';

create or replace function public.my_age_gate_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'has_date_of_birth', profile.date_of_birth is not null,
    'is_adult', coalesce(
      profile.date_of_birth <= (current_date - interval '18 years')::date,
      false
    )
  )
  from public.clerk_identities clerk_identity
  join public.profiles profile
    on profile.id = clerk_identity.profile_id
  where clerk_identity.issuer = auth.jwt() ->> 'iss'
    and clerk_identity.subject = auth.jwt() ->> 'sub'
    and auth.jwt() ->> 'role' = 'authenticated'
  limit 1;
$function$;

revoke all on function public.my_age_gate_status() from public, anon;
grant execute on function public.my_age_gate_status() to authenticated;

create or replace function public.set_my_date_of_birth(p_date_of_birth date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_profile_id uuid;
begin
  if auth.jwt() ->> 'role' is distinct from 'authenticated'
     or auth.jwt() ->> 'iss' is null
     or auth.jwt() ->> 'sub' is null then
    raise exception 'A verified signed-in account is required.'
      using errcode = '42501';
  end if;

  if p_date_of_birth is null or p_date_of_birth > current_date then
    raise exception 'Enter a valid date of birth.';
  end if;

  if p_date_of_birth > (current_date - interval '18 years')::date then
    raise exception 'AGE_RESTRICTED'
      using errcode = '42501';
  end if;

  select clerk_identity.profile_id
    into v_profile_id
  from public.clerk_identities clerk_identity
  where clerk_identity.issuer = auth.jwt() ->> 'iss'
    and clerk_identity.subject = auth.jwt() ->> 'sub'
  limit 1;

  if v_profile_id is null then
    raise exception 'The signed-in account profile could not be found.';
  end if;

  update public.profiles
  set date_of_birth = p_date_of_birth
  where id = v_profile_id
    and (date_of_birth is null or date_of_birth = p_date_of_birth);

  if not found then
    raise exception 'Date of birth is already set and cannot be changed. Contact support if it is incorrect.';
  end if;

  return true;
end;
$function$;

revoke all on function public.set_my_date_of_birth(date) from public, anon;
grant execute on function public.set_my_date_of_birth(date) to authenticated;

-- Require an adult DOB for every RLS policy and RPC that resolves the signed-in
-- application profile through current_profile_id(). The age-gate RPCs above use
-- the Clerk identity mapping directly so users can submit their DOB before access.
create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $function$
  select clerk_identity.profile_id
  from public.clerk_identities clerk_identity
  join public.profiles profile
    on profile.id = clerk_identity.profile_id
  where clerk_identity.issuer = auth.jwt() ->> 'iss'
    and clerk_identity.subject = auth.jwt() ->> 'sub'
    and auth.jwt() ->> 'role' = 'authenticated'
    and not public.is_profile_suspended(clerk_identity.profile_id)
    and profile.date_of_birth is not null
    and profile.date_of_birth <= (current_date - interval '18 years')::date
  limit 1;
$function$;

revoke all on function public.current_profile_id() from public, anon;
grant execute on function public.current_profile_id() to authenticated;
