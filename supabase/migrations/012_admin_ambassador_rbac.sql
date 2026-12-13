-- Platform authorization is kept separate from academic profile roles.
-- Existing profile.role values remain intact; legacy admins are carried over.

create table if not exists public.platform_role_assignments (
  profile_id uuid primary key references public.profiles(id) on delete restrict,
  role_key text not null check (role_key in ('ADMIN', 'AMBASSADOR', 'SUPER_ADMIN')),
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default timezone('utc', now()),
  is_permanent boolean not null default false,
  constraint platform_role_permanence_check
    check ((role_key = 'SUPER_ADMIN') = is_permanent)
);

create unique index if not exists idx_platform_single_super_admin
  on public.platform_role_assignments(role_key)
  where role_key = 'SUPER_ADMIN';

create table if not exists public.platform_permissions (
  permission_key text primary key,
  description text not null
);

create table if not exists public.platform_role_permissions (
  role_key text not null check (role_key in ('ADMIN', 'AMBASSADOR')),
  permission_key text not null references public.platform_permissions(permission_key) on delete cascade,
  primary key (role_key, permission_key)
);

create table if not exists public.ambassador_scopes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  college_id uuid not null references public.colleges(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete cascade,
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default timezone('utc', now()),
  unique (profile_id, college_id, branch_id)
);

create index if not exists idx_ambassador_scopes_profile
  on public.ambassador_scopes(profile_id, college_id, branch_id);
create unique index if not exists idx_ambassador_scopes_unique
  on public.ambassador_scopes(
    profile_id,
    college_id,
    coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

create table if not exists public.account_status_events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null,
  actor_profile_id uuid,
  action text not null check (action in ('suspended', 'reactivated')),
  reason text not null check (length(btrim(reason)) between 3 and 1000),
  created_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  check (expires_at is null or expires_at > created_at)
);

create index if not exists idx_account_status_events_latest
  on public.account_status_events(profile_id, created_at desc, id desc);

create or replace function public.order_platform_history_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_last_created_at timestamptz;
begin
  if tg_table_name = 'account_status_events' then
    perform 1 from public.profiles where id = new.profile_id for update;
    select max(event.created_at) into v_last_created_at
    from public.account_status_events event
    where event.profile_id = new.profile_id;
  else
    perform 1 from public.reports where id = new.report_id for update;
    select max(event.created_at) into v_last_created_at
    from public.report_assignment_events event
    where event.report_id = new.report_id;
  end if;

  new.created_at := greatest(
    pg_catalog.clock_timestamp(),
    coalesce(v_last_created_at + interval '1 microsecond', pg_catalog.clock_timestamp())
  );
  return new;
end;
$function$;

revoke all on function public.order_platform_history_event() from public, anon, authenticated;

drop trigger if exists trg_account_status_events_ordered on public.account_status_events;
create trigger trg_account_status_events_ordered
  before insert on public.account_status_events
  for each row execute function public.order_platform_history_event();

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_profile_id uuid,
  target_profile_id uuid,
  action text not null check (length(btrim(action)) between 1 and 120),
  target_type text not null check (length(btrim(target_type)) between 1 and 80),
  target_id text,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_audit_events_created
  on public.audit_events(created_at desc, id desc);
create index if not exists idx_audit_events_target
  on public.audit_events(target_profile_id, created_at desc);
create index if not exists idx_audit_events_actor
  on public.audit_events(actor_profile_id, created_at desc);

create table if not exists public.report_assignment_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  assignee_profile_id uuid,
  actor_profile_id uuid,
  action text not null check (action in ('assigned', 'unassigned')),
  reason text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_report_assignment_latest
  on public.report_assignment_events(report_id, created_at desc, id desc);
create index if not exists idx_report_assignment_assignee
  on public.report_assignment_events(assignee_profile_id, created_at desc);

drop trigger if exists trg_report_assignment_events_ordered on public.report_assignment_events;
create trigger trg_report_assignment_events_ordered
  before insert on public.report_assignment_events
  for each row execute function public.order_platform_history_event();

insert into public.platform_permissions (permission_key, description) values
  ('admin.dashboard.view', 'View platform-wide administration metrics'),
  ('admin.users.view', 'View user directory and profile activity'),
  ('admin.users.suspend', 'Suspend and reactivate student or ambassador accounts'),
  ('admin.users.delete', 'Permanently delete student or ambassador accounts'),
  ('admin.ambassadors.manage', 'Promote ambassadors and assign moderation scopes'),
  ('admin.content.view', 'View and manage platform-wide content'),
  ('admin.content.moderate', 'Moderate content across the platform'),
  ('admin.reports.manage', 'View, assign, and resolve all safety reports'),
  ('admin.audit.view', 'Read immutable administrative audit events'),
  ('admin.academics.manage', 'Manage global academic reference data'),
  ('admin.announcements.manage', 'Create and manage platform announcements'),
  ('ambassador.dashboard.view', 'View delegated moderation workload'),
  ('ambassador.content.moderate', 'Moderate content inside assigned academic scopes'),
  ('ambassador.reports.handle', 'Handle reports assigned within delegated scope')
on conflict (permission_key) do update
set description = excluded.description;

insert into public.platform_role_permissions (role_key, permission_key)
select 'ADMIN', permission_key
from public.platform_permissions
on conflict do nothing;

insert into public.platform_role_permissions (role_key, permission_key) values
  ('AMBASSADOR', 'ambassador.dashboard.view'),
  ('AMBASSADOR', 'ambassador.content.moderate'),
  ('AMBASSADOR', 'ambassador.reports.handle')
on conflict do nothing;

-- Preserve existing administrator access without trusting client profile writes.
insert into public.platform_role_assignments (
  profile_id,
  role_key,
  granted_by,
  is_permanent
)
select profile.id, 'ADMIN', null, false
from public.profiles profile
where profile.role = 'admin'
on conflict (profile_id) do nothing;

alter table public.platform_role_assignments enable row level security;
alter table public.platform_permissions enable row level security;
alter table public.platform_role_permissions enable row level security;
alter table public.ambassador_scopes enable row level security;
alter table public.account_status_events enable row level security;
alter table public.audit_events enable row level security;
alter table public.report_assignment_events enable row level security;

revoke all on public.platform_role_assignments from public, anon, authenticated;
revoke all on public.platform_permissions from public, anon, authenticated;
revoke all on public.platform_role_permissions from public, anon, authenticated;
revoke all on public.ambassador_scopes from public, anon, authenticated;
revoke all on public.account_status_events from public, anon, authenticated;
revoke all on public.audit_events from public, anon, authenticated;
revoke all on public.report_assignment_events from public, anon, authenticated;

grant select on public.platform_role_assignments to authenticated;
grant select on public.ambassador_scopes to authenticated;
grant select on public.account_status_events to authenticated;
grant select on public.audit_events to authenticated;
grant select on public.report_assignment_events to authenticated;

create or replace function public.prevent_immutable_event_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  raise exception 'This event history is immutable.'
    using errcode = '42501';
end;
$function$;

drop trigger if exists trg_account_status_events_immutable on public.account_status_events;
create trigger trg_account_status_events_immutable
  before update or delete on public.account_status_events
  for each row execute function public.prevent_immutable_event_mutation();

drop trigger if exists trg_audit_events_immutable on public.audit_events;
create trigger trg_audit_events_immutable
  before update or delete on public.audit_events
  for each row execute function public.prevent_immutable_event_mutation();

drop trigger if exists trg_report_assignment_events_immutable on public.report_assignment_events;
create trigger trg_report_assignment_events_immutable
  before update or delete on public.report_assignment_events
  for each row execute function public.prevent_immutable_event_mutation();

create or replace function public.protect_permanent_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'DELETE' then
    if old.role_key = 'SUPER_ADMIN' then
      raise exception 'The permanent Super Admin assignment cannot be removed.'
        using errcode = '42501';
    end if;
    return old;
  end if;

  if old.role_key = 'SUPER_ADMIN'
     and (new.role_key is distinct from old.role_key
       or new.profile_id is distinct from old.profile_id
       or new.is_permanent is distinct from old.is_permanent) then
    raise exception 'The permanent Super Admin assignment cannot be changed.'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_platform_super_admin_permanent on public.platform_role_assignments;
create trigger trg_platform_super_admin_permanent
  before update or delete on public.platform_role_assignments
  for each row execute function public.protect_permanent_super_admin();

create or replace function public.prevent_super_admin_profile_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if exists (
    select 1
    from public.platform_role_assignments assignment
    where assignment.profile_id = old.id
      and assignment.role_key = 'SUPER_ADMIN'
  ) then
    raise exception 'The permanent Super Admin account cannot be deleted.'
      using errcode = '42501';
  end if;
  return old;
end;
$function$;

drop trigger if exists trg_prevent_super_admin_profile_deletion on public.profiles;
create trigger trg_prevent_super_admin_profile_deletion
  before delete on public.profiles
  for each row execute function public.prevent_super_admin_profile_deletion();

create or replace function public.is_profile_suspended(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce((
    select status_event.action = 'suspended'
      and (
        status_event.expires_at is null
        or status_event.expires_at > pg_catalog.now()
      )
    from public.account_status_events status_event
    where status_event.profile_id = p_profile_id
    order by status_event.created_at desc, status_event.id desc
    limit 1
  ), false);
$function$;

create or replace function public.current_platform_role()
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce((
    select assignment.role_key
    from public.platform_role_assignments assignment
    where assignment.profile_id = public.current_profile_id()
  ), 'STUDENT');
$function$;

create or replace function public.has_permission(p_permission_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select case
    when public.current_profile_id() is null then false
    when public.current_platform_role() = 'SUPER_ADMIN' then true
    else exists (
      select 1
      from public.platform_role_assignments assignment
      join public.platform_role_permissions role_permission
        on role_permission.role_key = assignment.role_key
      where assignment.profile_id = public.current_profile_id()
        and role_permission.permission_key = p_permission_key
    )
  end;
$function$;

create or replace function public.can_moderate_content(
  p_college_id uuid,
  p_branch_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.has_permission('admin.content.moderate')
    or (
      public.current_platform_role() = 'AMBASSADOR'
      and public.has_permission('ambassador.content.moderate')
      and p_college_id is not null
      and exists (
        select 1
        from public.ambassador_scopes scope
        where scope.profile_id = public.current_profile_id()
          and scope.college_id = p_college_id
          and (scope.branch_id is null or scope.branch_id = p_branch_id)
      )
    );
$function$;

create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $function$
  select clerk_identity.profile_id
  from public.clerk_identities clerk_identity
  where clerk_identity.issuer = auth.jwt() ->> 'iss'
    and clerk_identity.subject = auth.jwt() ->> 'sub'
    and auth.jwt() ->> 'role' = 'authenticated'
    and not public.is_profile_suspended(clerk_identity.profile_id)
  limit 1;
$function$;

create or replace function public.my_account_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  with identity as (
    select clerk_identity.profile_id
    from public.clerk_identities clerk_identity
    where clerk_identity.issuer = auth.jwt() ->> 'iss'
      and clerk_identity.subject = auth.jwt() ->> 'sub'
      and auth.jwt() ->> 'role' = 'authenticated'
    limit 1
  ), latest_status as (
    select status_event.action, status_event.reason, status_event.created_at, status_event.expires_at
    from public.account_status_events status_event
    join identity on identity.profile_id = status_event.profile_id
    order by status_event.created_at desc, status_event.id desc
    limit 1
  )
  select jsonb_build_object(
    'profile_id', (select profile_id from identity),
    'suspended', coalesce(
      (select action = 'suspended'
        and (expires_at is null or expires_at > pg_catalog.now())
       from latest_status),
      false
    ),
    'reason', (select reason from latest_status),
    'suspended_at', (select created_at from latest_status),
    'suspended_until', (select expires_at from latest_status)
  );
$function$;

create or replace function public.my_platform_access()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'role', public.current_platform_role(),
    'permissions', case
      when public.current_platform_role() = 'SUPER_ADMIN' then coalesce((
        select jsonb_agg(permission.permission_key order by permission.permission_key)
        from public.platform_permissions permission
      ), '[]'::jsonb)
      else coalesce((
        select jsonb_agg(role_permission.permission_key order by role_permission.permission_key)
        from public.platform_role_assignments assignment
        join public.platform_role_permissions role_permission
          on role_permission.role_key = assignment.role_key
        where assignment.profile_id = public.current_profile_id()
      ), '[]'::jsonb)
    end,
    'scopes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'college_id', scope.college_id,
        'branch_id', scope.branch_id
      ) order by scope.college_id, scope.branch_id)
      from public.ambassador_scopes scope
      where scope.profile_id = public.current_profile_id()
    ), '[]'::jsonb)
  );
$function$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.current_platform_role() in ('ADMIN', 'SUPER_ADMIN');
$function$;

create or replace function public.is_mentor_or_higher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.is_admin() or exists (
    select 1
    from public.profiles profile
    where profile.id = public.current_profile_id()
      and profile.role in ('mentor', 'topper')
  );
$function$;

create or replace function public.is_verified_educator_or_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.is_admin() or exists (
    select 1
    from public.profiles profile
    where profile.id = public.current_profile_id()
      and profile.role in ('mentor', 'topper')
      and profile.is_verified
  );
$function$;

revoke all on function public.is_profile_suspended(uuid) from public, anon, authenticated;
revoke all on function public.current_platform_role() from public, anon;
revoke all on function public.has_permission(text) from public, anon;
revoke all on function public.can_moderate_content(uuid, uuid) from public, anon;
revoke all on function public.current_profile_id() from public, anon;
revoke all on function public.my_account_status() from public, anon;
revoke all on function public.my_platform_access() from public, anon;
revoke all on function public.is_admin() from public;
revoke all on function public.is_mentor_or_higher() from public, anon;
revoke all on function public.is_verified_educator_or_admin() from public, anon;

grant execute on function public.current_profile_id() to authenticated;
grant execute on function public.current_platform_role() to authenticated;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.can_moderate_content(uuid, uuid) to authenticated;
grant execute on function public.my_account_status() to authenticated;
grant execute on function public.my_platform_access() to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_mentor_or_higher() to authenticated;
grant execute on function public.is_verified_educator_or_admin() to authenticated;

create policy "Users and administrators read platform role assignments"
  on public.platform_role_assignments for select to authenticated
  using (
    profile_id = (select public.current_profile_id())
    or public.has_permission('admin.users.view')
  );

create policy "Ambassadors and administrators read delegated scopes"
  on public.ambassador_scopes for select to authenticated
  using (
    profile_id = (select public.current_profile_id())
    or public.has_permission('admin.ambassadors.manage')
  );

create policy "Account holders and administrators read suspension history"
  on public.account_status_events for select to authenticated
  using (
    profile_id = (select public.current_profile_id())
    or public.has_permission('admin.users.view')
  );

create policy "Authorized administrators read audit events"
  on public.audit_events for select to authenticated
  using (public.has_permission('admin.audit.view'));

create policy "Report participants and administrators read assignment history"
  on public.report_assignment_events for select to authenticated
  using (
    assignee_profile_id = (select public.current_profile_id())
    or actor_profile_id = (select public.current_profile_id())
    or public.has_permission('admin.reports.manage')
  );

create policy "Authenticated users read active platform permissions"
  on public.platform_permissions for select to authenticated
  using ((select public.current_profile_id()) is not null);
create policy "Authenticated users read active role permission map"
  on public.platform_role_permissions for select to authenticated
  using ((select public.current_profile_id()) is not null);

-- A suspension invalidates the database identity for every authenticated RLS
-- policy. This denies reads and writes even if Clerk session revocation lags.
do $suspension_guard$
declare
  policy_row record;
  statement text;
begin
  for policy_row in
    select schemaname, tablename, policyname, qual, with_check
    from pg_catalog.pg_policies
    where schemaname in ('public', 'storage')
      and roles @> array['authenticated'::name]
  loop
    statement := format(
      'alter policy %I on %I.%I',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );

    if policy_row.qual is not null then
      statement := statement || format(
        ' using ((%s) and (select public.current_profile_id()) is not null)',
        policy_row.qual
      );
    end if;
    if policy_row.with_check is not null then
      statement := statement || format(
        ' with check ((%s) and (select public.current_profile_id()) is not null)',
        policy_row.with_check
      );
    end if;

    execute statement;
  end loop;
end;
$suspension_guard$;

revoke execute on function public.prevent_immutable_event_mutation() from public, anon, authenticated;
revoke execute on function public.protect_permanent_super_admin() from public, anon, authenticated;
revoke execute on function public.prevent_super_admin_profile_deletion() from public, anon, authenticated;
revoke execute on function public.my_account_status() from public, anon;
revoke execute on function public.my_platform_access() from public, anon;
