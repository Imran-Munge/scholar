-- Administrative data and workflows. All privileged reads and writes are
-- exposed through authorization-checked functions, not client-side role data.

alter table public.notes
  add column if not exists is_hidden boolean not null default false,
  add column if not exists quarantined_file_path text;
alter table public.question_papers
  add column if not exists is_hidden boolean not null default false,
  add column if not exists quarantined_file_path text;
alter table public.unit_papers
  add column if not exists is_verified boolean not null default true,
  add column if not exists is_hidden boolean not null default false,
  add column if not exists quarantined_file_path text;
alter table public.resources
  add column if not exists college_id uuid references public.colleges(id) on delete set null,
  add column if not exists branch_id uuid references public.branches(id) on delete set null,
  add column if not exists is_approved boolean not null default true,
  add column if not exists is_hidden boolean not null default false,
  add column if not exists quarantined_file_path text;
alter table public.sessions
  add column if not exists college_id uuid references public.colleges(id) on delete set null,
  add column if not exists is_hidden boolean not null default false,
  add column if not exists quarantined_file_path text;
alter table public.community_posts
  add column if not exists is_hidden boolean not null default false;
alter table public.community_comments
  add column if not exists is_hidden boolean not null default false;

-- Preserve the published state of existing resources; newly uploaded rows
-- remain pending review by default.
alter table public.resources alter column is_approved set default false;
alter table public.unit_papers alter column is_verified set default false;
update public.resources resource
set branch_id = subject.branch_id
from public.subjects subject
where resource.subject_id = subject.id
  and resource.branch_id is null;

create index if not exists idx_notes_moderation on public.notes(is_hidden, is_verified, created_at desc);
create index if not exists idx_question_papers_moderation on public.question_papers(is_hidden, is_verified, created_at desc);
create index if not exists idx_unit_papers_moderation on public.unit_papers(is_hidden, is_verified, created_at desc);
create index if not exists idx_resources_moderation on public.resources(is_hidden, is_approved, created_at desc);
create index if not exists idx_sessions_moderation on public.sessions(is_hidden, is_published, created_at desc);
create index if not exists idx_community_posts_moderation on public.community_posts(is_hidden, created_at desc);

alter table public.reports
  add column if not exists moderation_status text not null default 'open'
    check (moderation_status in ('open', 'assigned', 'under_review', 'resolved', 'dismissed', 'escalated')),
  add column if not exists resolution_note text,
  add column if not exists resolved_by uuid,
  add column if not exists resolved_at timestamptz,
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

update public.reports
set moderation_status = case status::text
  when 'resolved' then 'resolved'
  when 'reviewed' then 'under_review'
  else 'open'
end;

create index if not exists idx_reports_moderation_status_created
  on public.reports(moderation_status, created_at desc);

create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  target_profile_id uuid not null,
  requested_by uuid not null,
  issuer text not null,
  subject text not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'completed')),
  requested_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz
);

create index if not exists idx_account_deletion_pending
  on public.account_deletion_requests(target_profile_id, requested_at desc)
  where status = 'pending';
create unique index if not exists idx_account_deletion_one_pending
  on public.account_deletion_requests(target_profile_id)
  where status = 'pending';
alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('moderation-quarantine', 'moderation-quarantine', false, 15728640)
on conflict (id) do update set public = false;

create or replace function public.write_audit_event(
  p_actor_profile_id uuid,
  p_target_profile_id uuid,
  p_action text,
  p_target_type text,
  p_target_id text,
  p_reason text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id uuid;
begin
  insert into public.audit_events (
    actor_profile_id,
    target_profile_id,
    action,
    target_type,
    target_id,
    reason,
    metadata
  )
  values (
    p_actor_profile_id,
    p_target_profile_id,
    p_action,
    p_target_type,
    p_target_id,
    nullif(pg_catalog.btrim(p_reason), ''),
    coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_id;
  return v_id;
end;
$function$;

revoke all on function public.write_audit_event(uuid, uuid, text, text, text, text, jsonb)
  from public, anon, authenticated;

create or replace function public.profile_can_moderate_scope(
  p_profile_id uuid,
  p_college_id uuid,
  p_branch_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select p_college_id is not null
    and exists (
      select 1
      from public.platform_role_assignments assignment
      join public.platform_role_permissions permission
        on permission.role_key = assignment.role_key
       and permission.permission_key = 'ambassador.content.moderate'
      join public.ambassador_scopes scope
        on scope.profile_id = assignment.profile_id
      where assignment.profile_id = p_profile_id
        and assignment.role_key = 'AMBASSADOR'
        and scope.college_id = p_college_id
        and (scope.branch_id is null or scope.branch_id = p_branch_id)
    );
$function$;

create or replace function public.report_is_in_scope(
  p_profile_id uuid,
  p_report_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_target_type text;
  v_target_id uuid;
  v_college_id uuid;
  v_branch_id uuid;
begin
  select report.target_type, report.target_id
  into v_target_type, v_target_id
  from public.reports report
  where report.id = p_report_id;

  if not found then
    return false;
  end if;

  case v_target_type
    when 'note' then
      select note.college_id, note.branch_id into v_college_id, v_branch_id
      from public.notes note where note.id = v_target_id;
    when 'question_paper' then
      select paper.college_id, paper.branch_id into v_college_id, v_branch_id
      from public.question_papers paper where paper.id = v_target_id;
    when 'unit_paper' then
      select paper.college_id, paper.branch_id into v_college_id, v_branch_id
      from public.unit_papers paper where paper.id = v_target_id;
    when 'resource' then
      select resource.college_id, resource.branch_id into v_college_id, v_branch_id
      from public.resources resource where resource.id = v_target_id;
    when 'session' then
      select session.college_id, session.branch_id into v_college_id, v_branch_id
      from public.sessions session where session.id = v_target_id;
    when 'community_post' then
      select community.college_id into v_college_id
      from public.community_posts post
      left join public.communities community on community.id = post.community_id
      where post.id = v_target_id;
    when 'community_comment' then
      select community.college_id into v_college_id
      from public.community_comments comment
      join public.community_posts post on post.id = comment.post_id
      left join public.communities community on community.id = post.community_id
      where comment.id = v_target_id;
    when 'profile' then
      select profile.college_id, profile.branch_id into v_college_id, v_branch_id
      from public.profiles profile where profile.id = v_target_id;
    else
      return false;
  end case;

  return public.profile_can_moderate_scope(p_profile_id, v_college_id, v_branch_id);
end;
$function$;

create or replace function public.can_handle_report(p_report_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.has_permission('admin.reports.manage')
    or (
      public.current_platform_role() = 'AMBASSADOR'
      and public.has_permission('ambassador.reports.handle')
      and exists (
        select 1
        from public.report_assignment_events assignment
        where assignment.report_id = p_report_id
          and assignment.action = 'assigned'
          and assignment.assignee_profile_id = public.current_profile_id()
          and not exists (
            select 1
            from public.report_assignment_events newer
            where newer.report_id = assignment.report_id
              and (newer.created_at, newer.id) > (assignment.created_at, assignment.id)
          )
      )
      and public.report_is_in_scope(public.current_profile_id(), p_report_id)
    );
$function$;

create or replace function public.admin_dashboard_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.current_profile_id();
  v_role text := public.current_platform_role();
begin
  if v_actor is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if v_role = 'AMBASSADOR' then
    if not public.has_permission('ambassador.dashboard.view') then
      raise exception 'Permission denied.' using errcode = '42501';
    end if;
    return jsonb_build_object(
      'role', v_role,
      'assigned_reports', (
        select count(*)
        from public.reports report
        where public.can_handle_report(report.id)
          and report.moderation_status not in ('resolved', 'dismissed')
      ),
      'scoped_content', (
        select count(*)
        from public.ambassador_scopes scope
        where scope.profile_id = v_actor
      )
    );
  end if;

  if not public.has_permission('admin.dashboard.view') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'role', v_role,
    'total_students', (
      select count(*)
      from public.profiles profile
      where profile.role = 'student'
        and not exists (
          select 1 from public.platform_role_assignments assignment
          where assignment.profile_id = profile.id
        )
    ),
    'active_accounts', (
      select count(*)
      from public.profiles profile
      where not public.is_profile_suspended(profile.id)
    ),
    'suspended_accounts', (
      select count(*)
      from public.profiles profile
      where public.is_profile_suspended(profile.id)
    ),
    'total_ambassadors', (
      select count(*) from public.platform_role_assignments
      where role_key = 'AMBASSADOR'
    ),
    'total_notes', (select count(*) from public.notes),
    'total_resources', (select count(*) from public.resources),
    'pending_uploads', (
      (select count(*) from public.notes where not is_verified and not is_hidden)
      + (select count(*) from public.question_papers where not is_verified and not is_hidden)
      + (select count(*) from public.unit_papers where not is_verified and not is_hidden)
      + (select count(*) from public.resources where not is_approved and not is_hidden)
    ),
    'pending_reports', (
      select count(*) from public.reports
      where moderation_status in ('open', 'assigned', 'under_review', 'escalated')
    ),
    'recent_activity', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', event.id,
        'action', event.action,
        'target_type', event.target_type,
        'target_id', event.target_id,
        'created_at', event.created_at,
        'actor_name', actor.name
      ) order by event.created_at desc)
      from (
        select * from public.audit_events
        order by created_at desc, id desc
        limit 8
      ) event
      left join public.profiles actor on actor.id = event.actor_profile_id
    ), '[]'::jsonb),
    'moderation_statistics', jsonb_build_object(
      'approved_content', (
        (select count(*) from public.notes where is_verified)
        + (select count(*) from public.question_papers where is_verified)
        + (select count(*) from public.unit_papers where is_verified)
        + (select count(*) from public.resources where is_approved)
      ),
      'hidden_content', (
        (select count(*) from public.notes where is_hidden)
        + (select count(*) from public.question_papers where is_hidden)
        + (select count(*) from public.unit_papers where is_hidden)
        + (select count(*) from public.resources where is_hidden)
        + (select count(*) from public.sessions where is_hidden)
      )
    )
  );
end;
$function$;

create or replace function public.admin_list_users(
  p_search text default null,
  p_platform_role text default null,
  p_account_status text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  profile_id uuid,
  name text,
  username text,
  email text,
  academic_role text,
  platform_role text,
  college_id uuid,
  college_name text,
  branch_id uuid,
  branch_name text,
  is_suspended boolean,
  suspension_reason text,
  suspended_until timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not public.has_permission('admin.users.view') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if pg_catalog.length(coalesce(p_search, '')) > 120 then
    raise exception 'Search value is too long.' using errcode = '22023';
  end if;
  if p_platform_role is not null
     and p_platform_role not in ('STUDENT', 'AMBASSADOR', 'ADMIN', 'SUPER_ADMIN') then
    raise exception 'Invalid platform role filter.' using errcode = '22023';
  end if;
  if p_account_status is not null
     and p_account_status not in ('active', 'suspended') then
    raise exception 'Invalid account status filter.' using errcode = '22023';
  end if;

  return query
  select
    profile.id,
    profile.name,
    profile.username,
    profile.email,
    profile.role::text,
    coalesce(assignment.role_key, 'STUDENT'),
    profile.college_id,
    college.name,
    profile.branch_id,
    branch.name,
    coalesce(latest.action = 'suspended'
      and (latest.expires_at is null or latest.expires_at > pg_catalog.now()), false),
    case when latest.action = 'suspended'
      and (latest.expires_at is null or latest.expires_at > pg_catalog.now())
      then latest.reason else null end,
    case when latest.action = 'suspended'
      and (latest.expires_at is null or latest.expires_at > pg_catalog.now())
      then latest.expires_at else null end,
    profile.created_at
  from public.profiles profile
  left join public.platform_role_assignments assignment on assignment.profile_id = profile.id
  left join public.colleges college on college.id = profile.college_id
  left join public.branches branch on branch.id = profile.branch_id
  left join lateral (
    select event.action, event.reason, event.expires_at
    from public.account_status_events event
    where event.profile_id = profile.id
    order by event.created_at desc, event.id desc
    limit 1
  ) latest on true
  where (
      nullif(pg_catalog.btrim(p_search), '') is null
      or profile.name ilike '%' || pg_catalog.btrim(p_search) || '%'
      or profile.username ilike '%' || pg_catalog.btrim(p_search) || '%'
      or profile.email ilike '%' || pg_catalog.btrim(p_search) || '%'
    )
    and (p_platform_role is null or coalesce(assignment.role_key, 'STUDENT') = p_platform_role)
    and (
      p_account_status is null
      or (p_account_status = 'suspended' and latest.action = 'suspended'
        and (latest.expires_at is null or latest.expires_at > pg_catalog.now()))
      or (p_account_status = 'active' and (
        latest.action is null
        or latest.action = 'reactivated'
        or (latest.action = 'suspended' and latest.expires_at <= pg_catalog.now())
      ))
    )
  order by profile.created_at desc, profile.id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;

create or replace function public.admin_get_user_detail(p_profile_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
begin
  if not public.has_permission('admin.users.view') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'profile', jsonb_build_object(
      'id', profile.id,
      'name', profile.name,
      'username', profile.username,
      'email', profile.email,
      'academic_role', profile.role,
      'platform_role', coalesce(assignment.role_key, 'STUDENT'),
      'college', college.name,
      'branch', branch.name,
      'created_at', profile.created_at
    ),
    'suspension_history', coalesce((
      select jsonb_agg(to_jsonb(event) order by event.created_at desc)
      from public.account_status_events event
      where event.profile_id = profile.id
    ), '[]'::jsonb),
    'activity', coalesce((
      select jsonb_agg(jsonb_build_object(
        'action', event.action,
        'target_type', event.target_type,
        'reason', event.reason,
        'created_at', event.created_at
      ) order by event.created_at desc)
      from (
        select * from public.audit_events
        where target_profile_id = profile.id or actor_profile_id = profile.id
        order by created_at desc, id desc
        limit 20
      ) event
    ), '[]'::jsonb),
    'contributions', jsonb_build_object(
      'notes', (select count(*) from public.notes where author_id = profile.id),
      'question_papers', (select count(*) from public.question_papers where uploaded_by = profile.id),
      'unit_papers', (select count(*) from public.unit_papers where uploaded_by = profile.id),
      'resources', (select count(*) from public.resources where uploaded_by = profile.id)
    )
  )
  into v_result
  from public.profiles profile
  left join public.platform_role_assignments assignment on assignment.profile_id = profile.id
  left join public.colleges college on college.id = profile.college_id
  left join public.branches branch on branch.id = profile.branch_id
  where profile.id = p_profile_id;

  if v_result is null then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  return v_result;
end;
$function$;

create or replace function public.admin_list_ambassadors()
returns table (
  profile_id uuid,
  name text,
  username text,
  email text,
  college_id uuid,
  college_name text,
  branch_id uuid,
  branch_name text,
  notes_count bigint,
  resources_count bigint,
  assigned_reports bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not public.has_permission('admin.ambassadors.manage') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  return query
  select
    profile.id,
    profile.name,
    profile.username,
    profile.email,
    scope.college_id,
    college.name,
    scope.branch_id,
    branch.name,
    (select count(*) from public.notes note where note.author_id = profile.id),
    (select count(*) from public.resources resource where resource.uploaded_by = profile.id),
    (select count(*)
     from public.report_assignment_events assignment
     join public.reports report on report.id = assignment.report_id
     where assignment.assignee_profile_id = profile.id
       and assignment.action = 'assigned'
       and not exists (
         select 1 from public.report_assignment_events newer
         where newer.report_id = assignment.report_id
           and (newer.created_at, newer.id) > (assignment.created_at, assignment.id)
       )
       and report.moderation_status not in ('resolved', 'dismissed'))
  from public.platform_role_assignments role_assignment
  join public.profiles profile on profile.id = role_assignment.profile_id
  left join public.ambassador_scopes scope on scope.profile_id = profile.id
  left join public.colleges college on college.id = scope.college_id
  left join public.branches branch on branch.id = scope.branch_id
  where role_assignment.role_key = 'AMBASSADOR'
  order by profile.name, college.name, branch.name;
end;
$function$;

create or replace function public.admin_change_platform_role(
  p_target_profile_id uuid,
  p_new_role text,
  p_reason text
)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.current_profile_id();
  v_actor_role text := public.current_platform_role();
  v_old_role text;
begin
  if v_actor is null or v_actor = p_target_profile_id then
    raise exception 'You cannot change your own platform role.' using errcode = '42501';
  end if;
  if p_new_role is null or p_new_role not in ('STUDENT', 'AMBASSADOR', 'ADMIN') then
    raise exception 'Invalid platform role.' using errcode = '22023';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_reason, ''))) not between 3 and 1000 then
    raise exception 'A role-change reason is required.' using errcode = '22023';
  end if;
  if not public.has_permission('admin.ambassadors.manage') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;

  perform 1 from public.profiles where id = p_target_profile_id for update;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;

  select assignment.role_key into v_old_role
  from public.platform_role_assignments assignment
  where assignment.profile_id = p_target_profile_id
  for update;
  v_old_role := coalesce(v_old_role, 'STUDENT');

  if v_old_role = 'SUPER_ADMIN' then
    raise exception 'The permanent Super Admin role cannot be changed.' using errcode = '42501';
  end if;
  if (v_old_role = 'ADMIN' or p_new_role = 'ADMIN') and v_actor_role <> 'SUPER_ADMIN' then
    raise exception 'Only the Super Admin may assign or revoke Admin roles.' using errcode = '42501';
  end if;
  if v_old_role = p_new_role then
    return p_new_role;
  end if;

  if p_new_role = 'STUDENT' then
    delete from public.platform_role_assignments
    where profile_id = p_target_profile_id;
    delete from public.ambassador_scopes
    where profile_id = p_target_profile_id;
  else
    insert into public.platform_role_assignments (
      profile_id, role_key, granted_by, is_permanent
    )
    values (p_target_profile_id, p_new_role, v_actor, false)
    on conflict (profile_id) do update
      set role_key = excluded.role_key,
          granted_by = excluded.granted_by,
          granted_at = pg_catalog.now(),
          is_permanent = false;
    if v_old_role = 'AMBASSADOR' and p_new_role <> 'AMBASSADOR' then
      delete from public.ambassador_scopes where profile_id = p_target_profile_id;
      with assigned_reports as (
        select report.id
        from public.reports report
        join lateral (
          select assignment.assignee_profile_id, assignment.action
          from public.report_assignment_events assignment
          where assignment.report_id = report.id
          order by assignment.created_at desc, assignment.id desc
          limit 1
        ) latest on true
        where latest.assignee_profile_id = p_target_profile_id
          and latest.action = 'assigned'
          and report.moderation_status not in ('resolved', 'dismissed')
      ), cleared_assignments as (
        insert into public.report_assignment_events (
          report_id, assignee_profile_id, actor_profile_id, action, reason
        )
        select id, null, v_actor, 'unassigned', p_reason
        from assigned_reports
        returning report_id
      )
      update public.reports report
      set moderation_status = 'open',
          status = 'open'::public.report_status,
          updated_at = pg_catalog.now()
      where report.id in (select report_id from cleared_assignments);
    end if;
  end if;

  perform public.write_audit_event(
    v_actor,
    p_target_profile_id,
    'platform_role.changed',
    'profile',
    p_target_profile_id::text,
    p_reason,
    jsonb_build_object('from', v_old_role, 'to', p_new_role)
  );
  return p_new_role;
end;
$function$;

create or replace function public.admin_set_ambassador_scope(
  p_ambassador_profile_id uuid,
  p_college_id uuid,
  p_branch_id uuid,
  p_enabled boolean,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.current_profile_id();
begin
  if v_actor is null or not public.has_permission('admin.ambassadors.manage') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if v_actor = p_ambassador_profile_id then
    raise exception 'You cannot assign moderation scope to yourself.' using errcode = '42501';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_reason, ''))) not between 3 and 1000 then
    raise exception 'A scope-change reason is required.' using errcode = '22023';
  end if;
  if p_enabled is null then
    raise exception 'Scope enabled state is required.' using errcode = '22023';
  end if;
  perform 1 from public.platform_role_assignments
  where profile_id = p_ambassador_profile_id and role_key = 'AMBASSADOR'
  for update;
  if not found then
    raise exception 'The target account is not an Ambassador.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.colleges where id = p_college_id) then
    raise exception 'College not found.' using errcode = 'P0002';
  end if;
  if p_branch_id is not null and not exists (
    select 1 from public.college_courses
    where college_id = p_college_id and course_id = p_branch_id
  ) then
    raise exception 'Department is not assigned to the selected college.' using errcode = '22023';
  end if;

  if p_enabled then
    insert into public.ambassador_scopes (
      profile_id, college_id, branch_id, granted_by
    )
    values (p_ambassador_profile_id, p_college_id, p_branch_id, v_actor)
    on conflict do nothing;
  else
    delete from public.ambassador_scopes
    where profile_id = p_ambassador_profile_id
      and college_id = p_college_id
      and branch_id is not distinct from p_branch_id;
  end if;

  perform public.write_audit_event(
    v_actor,
    p_ambassador_profile_id,
    case when p_enabled then 'ambassador.scope.granted' else 'ambassador.scope.revoked' end,
    'ambassador_scope',
    p_college_id::text || ':' || coalesce(p_branch_id::text, 'all'),
    p_reason,
    jsonb_build_object('college_id', p_college_id, 'branch_id', p_branch_id)
  );
end;
$function$;

create or replace function public.admin_suspend_user(
  p_target_profile_id uuid,
  p_reason text,
  p_duration_hours integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.current_profile_id();
  v_actor_role text := public.current_platform_role();
  v_target_role text;
  v_external_identity record;
  v_expiry timestamptz;
begin
  if v_actor is null or not public.has_permission('admin.users.suspend') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if v_actor = p_target_profile_id then
    raise exception 'You cannot suspend your own account.' using errcode = '42501';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_reason, ''))) not between 3 and 1000 then
    raise exception 'A suspension reason is required.' using errcode = '22023';
  end if;
  if p_duration_hours is not null and p_duration_hours not between 1 and 8760 then
    raise exception 'Suspension duration must be between 1 hour and 1 year.' using errcode = '22023';
  end if;

  perform 1 from public.profiles where id = p_target_profile_id for update;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  select coalesce(assignment.role_key, 'STUDENT') into v_target_role
  from public.profiles profile
  left join public.platform_role_assignments assignment on assignment.profile_id = profile.id
  where profile.id = p_target_profile_id;
  if v_target_role = 'SUPER_ADMIN' then
    raise exception 'The permanent Super Admin cannot be suspended.' using errcode = '42501';
  end if;
  if v_target_role = 'ADMIN' and v_actor_role <> 'SUPER_ADMIN' then
    raise exception 'Only the Super Admin may suspend an Admin.' using errcode = '42501';
  end if;
  if public.is_profile_suspended(p_target_profile_id) then
    raise exception 'The account is already suspended.' using errcode = '22023';
  end if;

  select identity.issuer, identity.subject
  into v_external_identity
  from public.clerk_identities identity
  where identity.profile_id = p_target_profile_id
  order by identity.created_at desc
  limit 1;

  v_expiry := case when p_duration_hours is null
    then null
    else pg_catalog.now() + pg_catalog.make_interval(hours => p_duration_hours)
  end;
  insert into public.account_status_events (
    profile_id, actor_profile_id, action, reason, expires_at
  )
  values (p_target_profile_id, v_actor, 'suspended', pg_catalog.btrim(p_reason), v_expiry);

  perform public.write_audit_event(
    v_actor,
    p_target_profile_id,
    'user.suspended',
    'profile',
    p_target_profile_id::text,
    p_reason,
    jsonb_build_object('expires_at', v_expiry, 'platform_role', v_target_role)
  );

  return jsonb_build_object(
    'issuer', v_external_identity.issuer,
    'subject', v_external_identity.subject,
    'expires_at', v_expiry
  );
end;
$function$;

create or replace function public.admin_reactivate_user(
  p_target_profile_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.current_profile_id();
  v_actor_role text := public.current_platform_role();
  v_target_role text;
begin
  if v_actor is null or not public.has_permission('admin.users.suspend') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if v_actor = p_target_profile_id then
    raise exception 'You cannot reactivate your own account.' using errcode = '42501';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_reason, ''))) not between 3 and 1000 then
    raise exception 'A reactivation reason is required.' using errcode = '22023';
  end if;

  perform 1 from public.profiles where id = p_target_profile_id for update;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  select coalesce(assignment.role_key, 'STUDENT') into v_target_role
  from public.profiles profile
  left join public.platform_role_assignments assignment on assignment.profile_id = profile.id
  where profile.id = p_target_profile_id;
  if v_target_role = 'SUPER_ADMIN'
     or (v_target_role = 'ADMIN' and v_actor_role <> 'SUPER_ADMIN') then
    raise exception 'Insufficient permission for this account.' using errcode = '42501';
  end if;
  if not public.is_profile_suspended(p_target_profile_id) then
    raise exception 'The account is not suspended.' using errcode = '22023';
  end if;

  insert into public.account_status_events (
    profile_id, actor_profile_id, action, reason
  )
  values (p_target_profile_id, v_actor, 'reactivated', pg_catalog.btrim(p_reason));
  perform public.write_audit_event(
    v_actor,
    p_target_profile_id,
    'user.reactivated',
    'profile',
    p_target_profile_id::text,
    p_reason,
    jsonb_build_object('platform_role', v_target_role)
  );
end;
$function$;

create or replace function public.admin_prepare_user_deletion(
  p_target_profile_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.current_profile_id();
  v_actor_role text := public.current_platform_role();
  v_target_role text;
  v_issuer text;
  v_subject text;
  v_request_id uuid;
  v_existing_request public.account_deletion_requests%rowtype;
begin
  if v_actor is null or not public.has_permission('admin.users.delete') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if v_actor = p_target_profile_id then
    raise exception 'You cannot delete your own account.' using errcode = '42501';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_reason, ''))) not between 10 and 1000 then
    raise exception 'A detailed deletion reason is required.' using errcode = '22023';
  end if;

  perform 1 from public.profiles where id = p_target_profile_id for update;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  select coalesce(assignment.role_key, 'STUDENT') into v_target_role
  from public.profiles profile
  left join public.platform_role_assignments assignment on assignment.profile_id = profile.id
  where profile.id = p_target_profile_id;
  if v_target_role = 'SUPER_ADMIN'
     or (v_target_role = 'ADMIN' and v_actor_role <> 'SUPER_ADMIN') then
    raise exception 'Insufficient permission to delete this account.' using errcode = '42501';
  end if;

  select identity.issuer, identity.subject into v_issuer, v_subject
  from public.clerk_identities identity
  where identity.profile_id = p_target_profile_id
  order by identity.created_at desc
  limit 1;
  if v_issuer is null or v_subject is null then
    raise exception 'The target has no linked Clerk identity; resolve identity linkage before deletion.'
      using errcode = '22023';
  end if;

  select * into v_existing_request
  from public.account_deletion_requests
  where target_profile_id = p_target_profile_id
    and status = 'pending'
  for update;
  if found then
    return jsonb_build_object(
      'request_id', v_existing_request.id,
      'issuer', v_existing_request.issuer,
      'subject', v_existing_request.subject
    );
  end if;

  insert into public.account_status_events (
    profile_id, actor_profile_id, action, reason
  )
  values (p_target_profile_id, v_actor, 'suspended', 'Account deletion pending: ' || pg_catalog.btrim(p_reason));

  insert into public.account_deletion_requests (
    target_profile_id, requested_by, issuer, subject, reason
  )
  values (p_target_profile_id, v_actor, v_issuer, v_subject, pg_catalog.btrim(p_reason))
  returning id into v_request_id;

  perform public.write_audit_event(
    v_actor,
    p_target_profile_id,
    'user.deletion_requested',
    'profile',
    p_target_profile_id::text,
    p_reason,
    jsonb_build_object('request_id', v_request_id)
  );
  return jsonb_build_object('request_id', v_request_id, 'issuer', v_issuer, 'subject', v_subject);
end;
$function$;

create or replace function public.admin_finalize_user_deletion(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.account_deletion_requests%rowtype;
begin
  select * into v_request
  from public.account_deletion_requests
  where id = p_request_id
  for update;
  if not found or v_request.status <> 'pending' then
    raise exception 'Deletion request is not pending.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.audit_events event
    where event.action = 'user.deletion_requested'
      and event.target_id = v_request.target_profile_id::text
      and event.metadata ->> 'request_id' = p_request_id::text
      and event.actor_profile_id = v_request.requested_by
  ) then
    raise exception 'Deletion request has no authorized administrative record.'
      using errcode = '42501';
  end if;

  delete from public.platform_role_assignments
  where profile_id = v_request.target_profile_id
    and role_key in ('ADMIN', 'AMBASSADOR');
  delete from public.profiles where id = v_request.target_profile_id;
  if not found then
    raise exception 'User profile was not deleted.' using errcode = 'P0002';
  end if;

  update public.account_deletion_requests
  set status = 'completed', completed_at = pg_catalog.now()
  where id = p_request_id;
  perform public.write_audit_event(
    v_request.requested_by,
    v_request.target_profile_id,
    'user.deleted',
    'profile',
    v_request.target_profile_id::text,
    v_request.reason,
    jsonb_build_object('request_id', p_request_id)
  );
end;
$function$;

create or replace function public.admin_list_reports(
  p_status text default 'open',
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  report_id uuid,
  reporter_id uuid,
  reporter_name text,
  target_type text,
  target_id uuid,
  target_title text,
  reason text,
  moderation_status text,
  assigned_to uuid,
  assigned_name text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not public.has_permission('admin.reports.manage')
     and not public.has_permission('ambassador.reports.handle') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if p_status not in ('all', 'open', 'assigned', 'under_review', 'resolved', 'dismissed', 'escalated') then
    raise exception 'Invalid report status.' using errcode = '22023';
  end if;
  return query
  select
    report.id,
    report.reporter_id,
    reporter.name,
    report.target_type,
    report.target_id,
    coalesce(
      note.title,
      question_paper.title,
      unit_paper.title,
      resource.title,
      session.title,
      post.title,
      comment.content,
      target_profile.name,
      'Deleted or unavailable content'
    ),
    report.reason,
    report.moderation_status,
    latest_assignment.assignee_profile_id,
    assignee.name,
    report.created_at
  from public.reports report
  left join public.profiles reporter on reporter.id = report.reporter_id
  left join public.profiles target_profile
    on report.target_type = 'profile' and target_profile.id = report.target_id
  left join public.notes note
    on report.target_type = 'note' and note.id = report.target_id
  left join public.question_papers question_paper
    on report.target_type = 'question_paper' and question_paper.id = report.target_id
  left join public.unit_papers unit_paper
    on report.target_type = 'unit_paper' and unit_paper.id = report.target_id
  left join public.resources resource
    on report.target_type = 'resource' and resource.id = report.target_id
  left join public.sessions session
    on report.target_type = 'session' and session.id = report.target_id
  left join public.community_posts post
    on report.target_type = 'community_post' and post.id = report.target_id
  left join public.community_comments comment
    on report.target_type = 'community_comment' and comment.id = report.target_id
  left join lateral (
    select assignment.assignee_profile_id
    from public.report_assignment_events assignment
    where assignment.report_id = report.id
    order by assignment.created_at desc, assignment.id desc
    limit 1
  ) latest_assignment on true
  left join public.profiles assignee on assignee.id = latest_assignment.assignee_profile_id
  where (p_status = 'all' or report.moderation_status = p_status)
    and (
      public.has_permission('admin.reports.manage')
      or public.can_handle_report(report.id)
    )
  order by report.created_at desc, report.id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;

create or replace function public.admin_assign_report(
  p_report_id uuid,
  p_ambassador_profile_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not public.has_permission('admin.ambassadors.manage')
     or not public.has_permission('admin.reports.manage') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_reason, ''))) not between 3 and 1000 then
    raise exception 'An assignment reason is required.' using errcode = '22023';
  end if;
  if p_ambassador_profile_id is not null then
    perform 1 from public.platform_role_assignments
    where profile_id = p_ambassador_profile_id and role_key = 'AMBASSADOR'
    for update;
    if not found then
      raise exception 'Assignee is not an Ambassador.' using errcode = '22023';
    end if;
  end if;
  perform 1 from public.reports where id = p_report_id for update;
  if not found then
    raise exception 'Report not found.' using errcode = 'P0002';
  end if;
  if p_ambassador_profile_id is not null then
    if not public.report_is_in_scope(p_ambassador_profile_id, p_report_id) then
      raise exception 'Report is outside the Ambassador delegated scope.' using errcode = '42501';
    end if;
  end if;

  insert into public.report_assignment_events (
    report_id, assignee_profile_id, actor_profile_id, action, reason
  )
  values (
    p_report_id,
    p_ambassador_profile_id,
    public.current_profile_id(),
    case when p_ambassador_profile_id is null then 'unassigned' else 'assigned' end,
    nullif(pg_catalog.btrim(p_reason), '')
  );
  update public.reports
  set moderation_status = case
        when p_ambassador_profile_id is null then 'open'
        else 'assigned'
      end,
      status = case
        when p_ambassador_profile_id is null then 'open'::public.report_status
        else 'reviewed'::public.report_status
      end,
      updated_at = pg_catalog.now()
  where id = p_report_id;
  perform public.write_audit_event(
    public.current_profile_id(),
    null,
    case when p_ambassador_profile_id is null then 'report.unassigned' else 'report.assigned' end,
    'report',
    p_report_id::text,
    p_reason,
    jsonb_build_object('assignee_profile_id', p_ambassador_profile_id)
  );
end;
$function$;

create or replace function public.admin_review_report(
  p_report_id uuid,
  p_status text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.current_profile_id();
begin
  if v_actor is null or not public.can_handle_report(p_report_id) then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('under_review', 'resolved', 'dismissed', 'escalated') then
    raise exception 'Invalid report decision.' using errcode = '22023';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_reason, ''))) not between 3 and 1000 then
    raise exception 'A moderation decision reason is required.' using errcode = '22023';
  end if;
  if public.current_platform_role() = 'AMBASSADOR'
     and p_status not in ('under_review', 'resolved', 'escalated') then
    raise exception 'Ambassadors cannot dismiss reports.' using errcode = '42501';
  end if;

  update public.reports
  set moderation_status = p_status,
      status = case
        when p_status in ('resolved', 'dismissed') then 'resolved'::public.report_status
        else 'reviewed'::public.report_status
      end,
      resolution_note = pg_catalog.btrim(p_reason),
      resolved_by = case when p_status in ('resolved', 'dismissed') then v_actor else null end,
      resolved_at = case when p_status in ('resolved', 'dismissed') then pg_catalog.now() else null end,
      updated_at = pg_catalog.now()
  where id = p_report_id;
  if not found then
    raise exception 'Report not found.' using errcode = 'P0002';
  end if;

  perform public.write_audit_event(
    v_actor,
    null,
    'report.' || p_status,
    'report',
    p_report_id::text,
    p_reason,
    '{}'::jsonb
  );
end;
$function$;

create or replace function public.admin_list_content(
  p_content_type text default 'all',
  p_status text default 'all',
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  content_type text,
  content_id uuid,
  title text,
  description text,
  uploader_id uuid,
  uploader_name text,
  college_id uuid,
  branch_id uuid,
  moderation_status text,
  file_bucket text,
  file_path text,
  quarantine_path text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not public.has_permission('admin.content.view')
     and not public.has_permission('ambassador.content.moderate') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if p_content_type not in ('all', 'note', 'question_paper', 'unit_paper', 'resource', 'session', 'community_post', 'community_comment') then
    raise exception 'Invalid content type.' using errcode = '22023';
  end if;
  if p_status is null or p_status not in ('all', 'pending', 'approved', 'hidden') then
    raise exception 'Invalid content status.' using errcode = '22023';
  end if;
  if pg_catalog.length(coalesce(p_search, '')) > 120 then
    raise exception 'Search value is too long.' using errcode = '22023';
  end if;

  return query
  with items as (
    select
      'note'::text as kind, note.id, note.title, note.description, note.author_id as uploader_id,
      author.name as uploader_name, note.college_id, note.branch_id,
      case when note.is_hidden then 'hidden' when note.is_verified then 'approved' else 'pending' end as state,
      'notes'::text as bucket, note.file_path, note.quarantined_file_path as quarantine, note.created_at
    from public.notes note
    left join public.profiles author on author.id = note.author_id
    where (p_content_type in ('all', 'note'))
      and (public.has_permission('admin.content.view')
        or public.can_moderate_content(note.college_id, note.branch_id))
    union all
    select
      'question_paper', paper.id, paper.title, null, paper.uploaded_by, author.name,
      paper.college_id, paper.branch_id,
      case when paper.is_hidden then 'hidden' when paper.is_verified then 'approved' else 'pending' end,
      'question-papers', paper.file_path, paper.quarantined_file_path, paper.created_at
    from public.question_papers paper
    left join public.profiles author on author.id = paper.uploaded_by
    where p_content_type in ('all', 'question_paper')
      and (public.has_permission('admin.content.view')
        or public.can_moderate_content(paper.college_id, paper.branch_id))
    union all
    select
      'unit_paper', paper.id, paper.title, null, paper.uploaded_by, author.name,
      paper.college_id, paper.branch_id,
      case when paper.is_hidden then 'hidden' when paper.is_verified then 'approved' else 'pending' end,
      'question-papers', paper.file_path, paper.quarantined_file_path, paper.created_at
    from public.unit_papers paper
    left join public.profiles author on author.id = paper.uploaded_by
    where p_content_type in ('all', 'unit_paper')
      and (public.has_permission('admin.content.view')
        or public.can_moderate_content(paper.college_id, paper.branch_id))
    union all
    select
      'resource', resource.id, resource.title, resource.description, resource.uploaded_by, author.name,
      resource.college_id, resource.branch_id,
      case when resource.is_hidden then 'hidden' when resource.is_approved then 'approved' else 'pending' end,
      'resources', resource.file_path, resource.quarantined_file_path, resource.created_at
    from public.resources resource
    left join public.profiles author on author.id = resource.uploaded_by
    where p_content_type in ('all', 'resource')
      and (public.has_permission('admin.content.view')
        or public.can_moderate_content(resource.college_id, resource.branch_id))
    union all
    select
      'session', session.id, session.title, session.description, session.host_id, host.name,
      session.college_id, session.branch_id,
      case when session.is_hidden then 'hidden' when session.is_published then 'approved' else 'pending' end,
      null::text, null::text, session.quarantined_file_path, session.created_at
    from public.sessions session
    left join public.profiles host on host.id = session.host_id
    where p_content_type in ('all', 'session')
      and (public.has_permission('admin.content.view')
        or public.can_moderate_content(session.college_id, session.branch_id))
    union all
    select
      'community_post', post.id, post.title, post.content, post.author_id, author.name,
      community.college_id, null::uuid,
      case when post.is_hidden then 'hidden' else 'approved' end,
      null::text, null::text, null::text, post.created_at
    from public.community_posts post
    left join public.profiles author on author.id = post.author_id
    left join public.communities community on community.id = post.community_id
    where p_content_type in ('all', 'community_post')
      and (public.has_permission('admin.content.view')
        or public.can_moderate_content(community.college_id, null))
    union all
    select
      'community_comment', comment.id, 'Community comment', comment.content, comment.author_id, author.name,
      community.college_id, null::uuid,
      case when comment.is_hidden then 'hidden' else 'approved' end,
      null::text, null::text, null::text, comment.created_at
    from public.community_comments comment
    left join public.profiles author on author.id = comment.author_id
    left join public.community_posts post on post.id = comment.post_id
    left join public.communities community on community.id = post.community_id
    where p_content_type in ('all', 'community_comment')
      and (public.has_permission('admin.content.view')
        or public.can_moderate_content(community.college_id, null))
  )
  select item.kind, item.id, item.title, item.description, item.uploader_id, item.uploader_name,
    item.college_id, item.branch_id, item.state, item.bucket, item.file_path, item.quarantine, item.created_at
  from items item
  where (p_status = 'all' or item.state = p_status)
    and (
      nullif(pg_catalog.btrim(p_search), '') is null
      or item.title ilike '%' || pg_catalog.btrim(p_search) || '%'
      or coalesce(item.description, '') ilike '%' || pg_catalog.btrim(p_search) || '%'
      or coalesce(item.uploader_name, '') ilike '%' || pg_catalog.btrim(p_search) || '%'
    )
  order by item.created_at desc, item.id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;

create or replace function public.admin_get_content_file(
  p_content_type text,
  p_content_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_college_id uuid;
  v_branch_id uuid;
  v_file_path text;
  v_quarantine_path text;
  v_bucket text;
  v_hidden boolean;
begin
  case p_content_type
    when 'note' then
      select college_id, branch_id, file_path, quarantined_file_path, is_hidden
      into v_college_id, v_branch_id, v_file_path, v_quarantine_path, v_hidden
      from public.notes where id = p_content_id;
      v_bucket := 'notes';
    when 'question_paper' then
      select college_id, branch_id, file_path, quarantined_file_path, is_hidden
      into v_college_id, v_branch_id, v_file_path, v_quarantine_path, v_hidden
      from public.question_papers where id = p_content_id;
      v_bucket := 'question-papers';
    when 'unit_paper' then
      select college_id, branch_id, file_path, quarantined_file_path, is_hidden
      into v_college_id, v_branch_id, v_file_path, v_quarantine_path, v_hidden
      from public.unit_papers where id = p_content_id;
      v_bucket := 'question-papers';
    when 'resource' then
      select college_id, branch_id, file_path, quarantined_file_path, is_hidden
      into v_college_id, v_branch_id, v_file_path, v_quarantine_path, v_hidden
      from public.resources where id = p_content_id;
      v_bucket := 'resources';
    else
      return jsonb_build_object('bucket', null, 'file_path', null, 'quarantine_path', null, 'hidden', false);
  end case;

  if not found then
    raise exception 'Content not found.' using errcode = 'P0002';
  end if;
  if not public.has_permission('admin.content.view')
     and not public.can_moderate_content(v_college_id, v_branch_id) then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'bucket', v_bucket,
    'file_path', v_file_path,
    'quarantine_path', v_quarantine_path,
    'hidden', v_hidden
  );
end;
$function$;

create or replace function public.admin_moderate_content(
  p_content_type text,
  p_content_id uuid,
  p_action text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.current_profile_id();
  v_college_id uuid;
  v_branch_id uuid;
  v_owner_id uuid;
  v_file_path text;
  v_quarantine_path text;
  v_bucket text;
  v_is_hidden boolean;
  v_is_ambassador boolean;
begin
  if v_actor is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('approve', 'reject', 'hide', 'unhide', 'delete') then
    raise exception 'Invalid moderation action.' using errcode = '22023';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_reason, ''))) not between 3 and 1000 then
    raise exception 'A moderation reason is required.' using errcode = '22023';
  end if;

  case p_content_type
    when 'note' then
      select college_id, branch_id, author_id, file_path, quarantined_file_path, is_hidden
      into v_college_id, v_branch_id, v_owner_id, v_file_path, v_quarantine_path, v_is_hidden
      from public.notes where id = p_content_id for update;
      v_bucket := 'notes';
    when 'question_paper' then
      select college_id, branch_id, uploaded_by, file_path, quarantined_file_path, is_hidden
      into v_college_id, v_branch_id, v_owner_id, v_file_path, v_quarantine_path, v_is_hidden
      from public.question_papers where id = p_content_id for update;
      v_bucket := 'question-papers';
    when 'unit_paper' then
      select college_id, branch_id, uploaded_by, file_path, quarantined_file_path, is_hidden
      into v_college_id, v_branch_id, v_owner_id, v_file_path, v_quarantine_path, v_is_hidden
      from public.unit_papers where id = p_content_id for update;
      v_bucket := 'question-papers';
    when 'resource' then
      select college_id, branch_id, uploaded_by, file_path, quarantined_file_path, is_hidden
      into v_college_id, v_branch_id, v_owner_id, v_file_path, v_quarantine_path, v_is_hidden
      from public.resources where id = p_content_id for update;
      v_bucket := 'resources';
    when 'session' then
      select college_id, branch_id, host_id, quarantined_file_path, is_hidden
      into v_college_id, v_branch_id, v_owner_id, v_quarantine_path, v_is_hidden
      from public.sessions where id = p_content_id for update;
    when 'community_post' then
      select community.college_id, null::uuid, post.author_id, post.is_hidden
      into v_college_id, v_branch_id, v_owner_id, v_is_hidden
      from public.community_posts post
      left join public.communities community on community.id = post.community_id
      where post.id = p_content_id for update of post;
    when 'community_comment' then
      select community.college_id, null::uuid, comment.author_id, comment.is_hidden
      into v_college_id, v_branch_id, v_owner_id, v_is_hidden
      from public.community_comments comment
      join public.community_posts post on post.id = comment.post_id
      left join public.communities community on community.id = post.community_id
      where comment.id = p_content_id for update of comment;
    else
      raise exception 'Unsupported content type.' using errcode = '22023';
  end case;

  if not found then
    raise exception 'Content not found.' using errcode = 'P0002';
  end if;
  v_is_ambassador := public.current_platform_role() = 'AMBASSADOR';
  if not public.has_permission('admin.content.moderate')
     and not public.can_moderate_content(v_college_id, v_branch_id) then
    raise exception 'Content is outside your delegated moderation scope.'
      using errcode = '42501';
  end if;
  if p_action = 'delete' and v_is_ambassador then
    raise exception 'Ambassadors may hide scoped content but cannot permanently delete it.'
      using errcode = '42501';
  end if;
  if p_action = 'unhide' and v_is_hidden is distinct from true then
    raise exception 'Content is not hidden.' using errcode = '22023';
  end if;

  if p_content_type in ('note', 'question_paper', 'unit_paper', 'resource', 'session')
     and v_file_path is not null then
    v_quarantine_path := 'quarantine/' || p_content_type || '/' || p_content_id::text;
  end if;

  perform pg_catalog.set_config('app.content_action_in_progress', 'on', true);
  perform pg_catalog.set_config('app.bypass_learning_column_lock', 'on', true);
  perform pg_catalog.set_config('app.moderation_reason', pg_catalog.btrim(p_reason), true);

  if p_content_type = 'note' then
    if p_action in ('approve', 'reject', 'hide', 'unhide', 'delete') then
      update public.notes set
        is_verified = case p_action when 'approve' then true when 'reject' then false else is_verified end,
        is_hidden = case p_action when 'approve' then false when 'unhide' then false else true end,
        quarantined_file_path = case p_action when 'approve' then null when 'unhide' then null else v_quarantine_path end
      where id = p_content_id;
    end if;
  elsif p_content_type = 'question_paper' then
    update public.question_papers set
      is_verified = case p_action when 'approve' then true when 'reject' then false else is_verified end,
      is_hidden = case p_action when 'approve' then false when 'unhide' then false else true end,
      quarantined_file_path = case p_action when 'approve' then null when 'unhide' then null else v_quarantine_path end
    where id = p_content_id;
  elsif p_content_type = 'unit_paper' then
    update public.unit_papers set
      is_verified = case p_action when 'approve' then true when 'reject' then false else is_verified end,
      is_hidden = case p_action when 'approve' then false when 'unhide' then false else true end,
      quarantined_file_path = case p_action when 'approve' then null when 'unhide' then null else v_quarantine_path end
    where id = p_content_id;
  elsif p_content_type = 'resource' then
    update public.resources set
      is_approved = case p_action when 'approve' then true when 'reject' then false else is_approved end,
      is_hidden = case p_action when 'approve' then false when 'unhide' then false else true end,
      quarantined_file_path = case p_action when 'approve' then null when 'unhide' then null else v_quarantine_path end
    where id = p_content_id;
  elsif p_content_type = 'session' then
    update public.sessions set
      is_published = case p_action when 'approve' then true when 'reject' then false else is_published end,
      is_hidden = case p_action when 'approve' then false when 'unhide' then false else true end,
      quarantined_file_path = case p_action when 'approve' then null when 'unhide' then null else v_quarantine_path end
    where id = p_content_id;
  elsif p_content_type = 'community_post' then
    update public.community_posts
    set is_hidden = case when p_action in ('approve', 'unhide') then false else true end
    where id = p_content_id;
  else
    update public.community_comments
    set is_hidden = case when p_action in ('approve', 'unhide') then false else true end
    where id = p_content_id;
  end if;

  perform pg_catalog.set_config('app.bypass_learning_column_lock', 'off', true);
  perform pg_catalog.set_config('app.content_action_in_progress', 'off', true);
  perform public.write_audit_event(
    v_actor,
    v_owner_id,
    'content.' || case when p_action = 'delete' then 'deletion_requested' else p_action end,
    p_content_type,
    p_content_id::text,
    p_reason,
    jsonb_build_object('college_id', v_college_id, 'branch_id', v_branch_id)
  );

  return jsonb_build_object(
    'content_type', p_content_type,
    'content_id', p_content_id,
    'bucket', v_bucket,
    'file_path', v_file_path,
    'quarantine_path', v_quarantine_path,
    'action', p_action,
    'finalize_delete', p_action = 'delete'
  );
end;
$function$;

create or replace function public.admin_finalize_content_delete(
  p_content_type text,
  p_content_id uuid,
  p_actor_profile_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not exists (
    select 1 from public.audit_events event
    where event.action = 'content.deletion_requested'
      and event.target_type = p_content_type
      and event.target_id = p_content_id::text
      and event.actor_profile_id = p_actor_profile_id
  ) then
    raise exception 'No authorized content deletion request exists.' using errcode = '42501';
  end if;
  perform pg_catalog.set_config('app.skip_content_audit', 'on', true);
  case p_content_type
    when 'note' then delete from public.notes where id = p_content_id and is_hidden;
    when 'question_paper' then delete from public.question_papers where id = p_content_id and is_hidden;
    when 'unit_paper' then delete from public.unit_papers where id = p_content_id and is_hidden;
    when 'resource' then delete from public.resources where id = p_content_id and is_hidden;
    when 'session' then delete from public.sessions where id = p_content_id and is_hidden;
    when 'community_post' then delete from public.community_posts where id = p_content_id and is_hidden;
    when 'community_comment' then delete from public.community_comments where id = p_content_id and is_hidden;
    else raise exception 'Unsupported content type.' using errcode = '22023';
  end case;
  if not found then
    raise exception 'Content is not hidden or was not found.' using errcode = 'P0002';
  end if;
  perform public.write_audit_event(
    p_actor_profile_id,
    null,
    'content.deleted',
    p_content_type,
    p_content_id::text,
    null,
    '{}'::jsonb
  );
end;
$function$;

create or replace function public.admin_review_profile_verification(
  p_request_id uuid,
  p_decision text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.current_profile_id();
  v_request public.verification_requests%rowtype;
begin
  if v_actor is null or not public.has_permission('admin.users.view') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Invalid verification decision.' using errcode = '22023';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_reason, ''))) not between 3 and 1000 then
    raise exception 'A verification decision reason is required.' using errcode = '22023';
  end if;
  select * into v_request
  from public.verification_requests
  where id = p_request_id and status = 'pending'
  for update;
  if not found then
    raise exception 'Pending verification request not found.' using errcode = 'P0002';
  end if;

  update public.verification_requests
  set status = p_decision::public.verification_status,
      reviewed_by = v_actor,
      reviewed_at = pg_catalog.now()
  where id = p_request_id;
  if p_decision = 'approved' then
    update public.profiles
    set role = v_request.requested_role, is_verified = true
    where id = v_request.user_id;
  end if;
  perform public.write_audit_event(
    v_actor,
    v_request.user_id,
    'profile.verification.' || p_decision,
    'verification_request',
    p_request_id::text,
    p_reason,
    jsonb_build_object('requested_role', v_request.requested_role)
  );
end;
$function$;

create or replace function public.audit_content_moderation_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_old jsonb := to_jsonb(old);
  v_new jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_action text;
  v_id text;
  v_owner uuid;
  v_hidden boolean;
begin
  if current_setting('app.skip_content_audit', true) = 'on'
     or current_setting('app.content_action_in_progress', true) = 'on' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
  v_id := coalesce(v_new ->> 'id', v_old ->> 'id');
  v_owner := coalesce(
    nullif(coalesce(v_new ->> 'author_id', v_old ->> 'author_id'), '')::uuid,
    nullif(coalesce(v_new ->> 'uploaded_by', v_old ->> 'uploaded_by'), '')::uuid,
    nullif(coalesce(v_new ->> 'host_id', v_old ->> 'host_id'), '')::uuid
  );
  v_hidden := coalesce((v_new ->> 'is_hidden')::boolean, false);

  if tg_op = 'DELETE' then
    v_action := 'content.deleted';
  elsif v_old ->> 'is_hidden' is distinct from v_new ->> 'is_hidden' then
    v_action := case when v_hidden then 'content.hidden' else 'content.unhidden' end;
  elsif v_old ->> 'is_verified' is distinct from v_new ->> 'is_verified'
     or v_old ->> 'is_approved' is distinct from v_new ->> 'is_approved'
     or v_old ->> 'is_published' is distinct from v_new ->> 'is_published' then
    v_action := 'content.moderation_status_changed';
  else
    return new;
  end if;

  perform public.write_audit_event(
    public.current_profile_id(),
    v_owner,
    v_action,
    tg_table_name,
    v_id,
    current_setting('app.moderation_reason', true),
    '{}'::jsonb
  );
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function public.audit_content_moderation_change() from public, anon, authenticated;

create or replace function public.protect_moderation_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_old jsonb;
  v_new jsonb := to_jsonb(new);
begin
  if tg_op = 'INSERT' then
    if v_new -> 'is_hidden' is not null and v_new -> 'is_hidden' <> 'false'::jsonb then
      raise exception 'New content must be visible only through the default moderation state.'
        using errcode = '42501';
    end if;
    if tg_table_name = 'resources'
       and v_new -> 'is_approved' is distinct from 'false'::jsonb then
      raise exception 'New resources must be submitted for review.'
        using errcode = '42501';
    end if;
    if tg_table_name in ('notes', 'question_papers', 'unit_papers')
       and v_new -> 'is_verified' is distinct from 'false'::jsonb then
      raise exception 'New academic uploads must be submitted for review.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  v_old := to_jsonb(old);
  if current_setting('app.content_action_in_progress', true) = 'on' then
    return new;
  end if;

  if v_old -> 'is_hidden' is distinct from v_new -> 'is_hidden'
     or v_old -> 'quarantined_file_path' is distinct from v_new -> 'quarantined_file_path'
     or (tg_table_name = 'resources'
       and v_old -> 'is_approved' is distinct from v_new -> 'is_approved')
     or (tg_table_name in ('notes', 'question_papers', 'unit_papers')
       and v_old -> 'is_verified' is distinct from v_new -> 'is_verified') then
    raise exception 'Moderation fields may only be changed through the authorized moderation workflow.'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

revoke all on function public.protect_moderation_columns() from public, anon, authenticated;

drop trigger if exists trg_notes_moderation_protected on public.notes;
create trigger trg_notes_moderation_protected
  before insert or update on public.notes
  for each row execute function public.protect_moderation_columns();
drop trigger if exists trg_question_papers_moderation_protected on public.question_papers;
create trigger trg_question_papers_moderation_protected
  before insert or update on public.question_papers
  for each row execute function public.protect_moderation_columns();
drop trigger if exists trg_unit_papers_moderation_protected on public.unit_papers;
create trigger trg_unit_papers_moderation_protected
  before insert or update on public.unit_papers
  for each row execute function public.protect_moderation_columns();
drop trigger if exists trg_resources_moderation_protected on public.resources;
create trigger trg_resources_moderation_protected
  before insert or update on public.resources
  for each row execute function public.protect_moderation_columns();
drop trigger if exists trg_sessions_moderation_protected on public.sessions;
create trigger trg_sessions_moderation_protected
  before insert or update on public.sessions
  for each row execute function public.protect_moderation_columns();
drop trigger if exists trg_community_posts_moderation_protected on public.community_posts;
create trigger trg_community_posts_moderation_protected
  before insert or update on public.community_posts
  for each row execute function public.protect_moderation_columns();
drop trigger if exists trg_community_comments_moderation_protected on public.community_comments;
create trigger trg_community_comments_moderation_protected
  before insert or update on public.community_comments
  for each row execute function public.protect_moderation_columns();

drop trigger if exists trg_notes_moderation_audit on public.notes;
create trigger trg_notes_moderation_audit
  after update or delete on public.notes
  for each row execute function public.audit_content_moderation_change();
drop trigger if exists trg_question_papers_moderation_audit on public.question_papers;
create trigger trg_question_papers_moderation_audit
  after update or delete on public.question_papers
  for each row execute function public.audit_content_moderation_change();
drop trigger if exists trg_unit_papers_moderation_audit on public.unit_papers;
create trigger trg_unit_papers_moderation_audit
  after update or delete on public.unit_papers
  for each row execute function public.audit_content_moderation_change();
drop trigger if exists trg_resources_moderation_audit on public.resources;
create trigger trg_resources_moderation_audit
  after update or delete on public.resources
  for each row execute function public.audit_content_moderation_change();
drop trigger if exists trg_sessions_moderation_audit on public.sessions;
create trigger trg_sessions_moderation_audit
  after update or delete on public.sessions
  for each row execute function public.audit_content_moderation_change();
drop trigger if exists trg_community_posts_moderation_audit on public.community_posts;
create trigger trg_community_posts_moderation_audit
  after update or delete on public.community_posts
  for each row execute function public.audit_content_moderation_change();
drop trigger if exists trg_community_comments_moderation_audit on public.community_comments;
create trigger trg_community_comments_moderation_audit
  after update or delete on public.community_comments
  for each row execute function public.audit_content_moderation_change();

-- Direct owners may still edit their own content; moderation scope grants
-- delegated managers row-level access without allowing changes to ownership.
drop policy if exists "Notes readable by authenticated" on public.notes;
create policy "Visible notes readable by authenticated" on public.notes
  for select to authenticated
  using (
    (select public.current_profile_id()) is not null
    and (
      not is_hidden
      or author_id = (select public.current_profile_id())
      or public.has_permission('admin.content.view')
      or public.can_moderate_content(college_id, branch_id)
    )
  );
drop policy if exists "Owners or admins update notes" on public.notes;
create policy "Owners or delegated moderators update notes" on public.notes
  for update to authenticated
  using (
    author_id = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  )
  with check (
    author_id = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  );
drop policy if exists "Owners or admins delete notes" on public.notes;
create policy "Owners or delegated moderators delete notes" on public.notes
  for delete to authenticated
  using (
    author_id = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  );

drop policy if exists "Question papers readable by authenticated" on public.question_papers;
create policy "Visible question papers readable by authenticated" on public.question_papers
  for select to authenticated
  using (
    (select public.current_profile_id()) is not null
    and (
      not is_hidden
      or uploaded_by = (select public.current_profile_id())
      or public.has_permission('admin.content.view')
      or public.can_moderate_content(college_id, branch_id)
    )
  );
drop policy if exists "Owners or admins update question papers" on public.question_papers;
create policy "Owners or delegated moderators update question papers" on public.question_papers
  for update to authenticated
  using (
    uploaded_by = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  )
  with check (
    uploaded_by = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  );
drop policy if exists "Owners or admins delete question papers" on public.question_papers;
create policy "Owners or delegated moderators delete question papers" on public.question_papers
  for delete to authenticated
  using (
    uploaded_by = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  );

drop policy if exists "Unit papers readable by authenticated" on public.unit_papers;
create policy "Visible unit papers readable by authenticated" on public.unit_papers
  for select to authenticated
  using (
    (select public.current_profile_id()) is not null
    and (
      not is_hidden
      or uploaded_by = (select public.current_profile_id())
      or public.has_permission('admin.content.view')
      or public.can_moderate_content(college_id, branch_id)
    )
  );
drop policy if exists "Owners or admins update unit papers" on public.unit_papers;
create policy "Owners or delegated moderators update unit papers" on public.unit_papers
  for update to authenticated
  using (
    uploaded_by = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  )
  with check (
    uploaded_by = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  );
drop policy if exists "Owners or admins delete unit papers" on public.unit_papers;
create policy "Owners or delegated moderators delete unit papers" on public.unit_papers
  for delete to authenticated
  using (
    uploaded_by = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  );

drop policy if exists "Resources readable by authenticated" on public.resources;
create policy "Visible resources readable by authenticated" on public.resources
  for select to authenticated
  using (
    (select public.current_profile_id()) is not null
    and (
      not is_hidden
      or uploaded_by = (select public.current_profile_id())
      or public.has_permission('admin.content.view')
      or public.can_moderate_content(college_id, branch_id)
    )
  );
drop policy if exists "Owners or admins delete resources" on public.resources;
create policy "Owners or delegated moderators delete resources" on public.resources
  for delete to authenticated
  using (
    uploaded_by = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  );
create policy "Owners or delegated moderators update resources" on public.resources
  for update to authenticated
  using (
    uploaded_by = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  )
  with check (
    uploaded_by = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  );

drop policy if exists "Published sessions readable by authenticated" on public.sessions;
drop policy if exists "Sessions readable by authenticated" on public.sessions;
create policy "Visible published sessions readable by authenticated" on public.sessions
  for select to authenticated
  using (
    (select public.current_profile_id()) is not null
    and (
      (is_published and not is_hidden)
      or host_id = (select public.current_profile_id())
      or public.has_permission('admin.content.view')
      or public.can_moderate_content(college_id, branch_id)
    )
  );
drop policy if exists "Verified hosts or admins update sessions" on public.sessions;
drop policy if exists "Hosts or admins update sessions" on public.sessions;
create policy "Hosts or delegated moderators update sessions" on public.sessions
  for update to authenticated
  using (
    host_id = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  )
  with check (
    host_id = (select public.current_profile_id())
    or public.can_moderate_content(college_id, branch_id)
  );

drop policy if exists "Community posts readable by authenticated" on public.community_posts;
create policy "Visible community posts readable by authenticated" on public.community_posts
  for select to authenticated
  using (
    (select public.current_profile_id()) is not null
    and (
      not is_hidden
      or author_id = (select public.current_profile_id())
      or exists (
        select 1 from public.communities community
        where community.id = community_id
          and public.can_moderate_content(community.college_id, null)
      )
    )
  );
drop policy if exists "Authors or admins update posts" on public.community_posts;
create policy "Authors or delegated moderators update posts" on public.community_posts
  for update to authenticated
  using (
    author_id = (select public.current_profile_id())
    or exists (
      select 1 from public.communities community
      where community.id = community_id
        and public.can_moderate_content(community.college_id, null)
    )
  )
  with check (
    author_id = (select public.current_profile_id())
    or exists (
      select 1 from public.communities community
      where community.id = community_posts.community_id
        and public.can_moderate_content(community.college_id, null)
    )
  );
drop policy if exists "Authors or admins delete posts" on public.community_posts;
create policy "Authors or delegated moderators delete posts" on public.community_posts
  for delete to authenticated
  using (
    author_id = (select public.current_profile_id())
    or exists (
      select 1 from public.communities community
      where community.id = community_posts.community_id
        and public.can_moderate_content(community.college_id, null)
    )
  );

drop policy if exists "Community comments readable by authenticated" on public.community_comments;
create policy "Visible community comments readable by authenticated" on public.community_comments
  for select to authenticated
  using (
    (select public.current_profile_id()) is not null
    and (
      not is_hidden
      or author_id = (select public.current_profile_id())
      or exists (
        select 1
        from public.community_posts post
        join public.communities community on community.id = post.community_id
        where post.id = post_id
          and public.can_moderate_content(community.college_id, null)
      )
    )
  );
drop policy if exists "Authors or admins update comments" on public.community_comments;
create policy "Authors or delegated moderators update comments" on public.community_comments
  for update to authenticated
  using (
    author_id = (select public.current_profile_id())
    or exists (
      select 1 from public.community_posts post
      join public.communities community on community.id = post.community_id
      where post.id = community_comments.post_id
        and public.can_moderate_content(community.college_id, null)
    )
  )
  with check (
    author_id = (select public.current_profile_id())
    or exists (
      select 1 from public.community_posts post
      join public.communities community on community.id = post.community_id
      where post.id = community_comments.post_id
        and public.can_moderate_content(community.college_id, null)
    )
  );
drop policy if exists "Authors or admins delete comments" on public.community_comments;
create policy "Authors or delegated moderators delete comments" on public.community_comments
  for delete to authenticated
  using (
    author_id = (select public.current_profile_id())
    or exists (
      select 1 from public.community_posts post
      join public.communities community on community.id = post.community_id
      where post.id = community_comments.post_id
        and public.can_moderate_content(community.college_id, null)
    )
  );

drop policy if exists "Users submit reports and admins view all" on public.reports;
create policy "Reporters administrators and assigned ambassadors read reports"
  on public.reports for select to authenticated
  using (
    reporter_id = (select public.current_profile_id())
    or public.can_handle_report(id)
  );
drop policy if exists "Authenticated users create reports" on public.reports;
create policy "Authenticated users create open reports"
  on public.reports for insert to authenticated
  with check (
    reporter_id = (select public.current_profile_id())
    and status = 'open'
    and moderation_status = 'open'
  );
drop policy if exists "Only admins update reports" on public.reports;
revoke update, delete on public.reports from public, anon, authenticated;

revoke delete on public.profiles from public, anon, authenticated;

-- The private quarantine bucket intentionally has no authenticated storage
-- policies. Storage operations are performed by the trusted service role.

revoke all on function public.profile_can_moderate_scope(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.report_is_in_scope(uuid, uuid) from public, anon, authenticated;
revoke all on function public.can_handle_report(uuid) from public, anon;
revoke all on function public.admin_finalize_user_deletion(uuid) from public, anon, authenticated;
revoke all on function public.admin_finalize_content_delete(text, uuid, uuid) from public, anon, authenticated;

grant execute on function public.can_handle_report(uuid) to authenticated;
revoke all on function public.admin_dashboard_summary() from public, anon, authenticated;
revoke all on function public.admin_list_users(text, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.admin_get_user_detail(uuid) from public, anon, authenticated;
revoke all on function public.admin_list_ambassadors() from public, anon, authenticated;
revoke all on function public.admin_change_platform_role(uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_set_ambassador_scope(uuid, uuid, uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.admin_suspend_user(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.admin_reactivate_user(uuid, text) from public, anon, authenticated;
revoke all on function public.admin_prepare_user_deletion(uuid, text) from public, anon, authenticated;
revoke all on function public.admin_list_reports(text, integer, integer) from public, anon, authenticated;
revoke all on function public.admin_assign_report(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.admin_review_report(uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_list_content(text, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.admin_get_content_file(text, uuid) from public, anon, authenticated;
revoke all on function public.admin_moderate_content(text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_review_profile_verification(uuid, text, text) from public, anon, authenticated;

grant execute on function public.admin_dashboard_summary() to authenticated;
grant execute on function public.admin_list_users(text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_get_user_detail(uuid) to authenticated;
grant execute on function public.admin_list_ambassadors() to authenticated;
grant execute on function public.admin_change_platform_role(uuid, text, text) to authenticated;
grant execute on function public.admin_set_ambassador_scope(uuid, uuid, uuid, boolean, text) to authenticated;
grant execute on function public.admin_suspend_user(uuid, text, integer) to authenticated;
grant execute on function public.admin_reactivate_user(uuid, text) to authenticated;
grant execute on function public.admin_prepare_user_deletion(uuid, text) to authenticated;
grant execute on function public.admin_list_reports(text, integer, integer) to authenticated;
grant execute on function public.admin_assign_report(uuid, uuid, text) to authenticated;
grant execute on function public.admin_review_report(uuid, text, text) to authenticated;
grant execute on function public.admin_list_content(text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_get_content_file(text, uuid) to authenticated;
grant execute on function public.admin_moderate_content(text, uuid, text, text) to authenticated;
grant execute on function public.admin_finalize_user_deletion(uuid) to service_role;
grant execute on function public.admin_finalize_content_delete(text, uuid, uuid) to service_role;
grant execute on function public.admin_review_profile_verification(uuid, text, text) to authenticated;

revoke all on function public.write_audit_event(uuid, uuid, text, text, text, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.admin_finalize_user_deletion(uuid)
  from public, anon, authenticated;
revoke all on function public.admin_finalize_content_delete(text, uuid, uuid)
  from public, anon, authenticated;

-- The permanent Super Admin may only be provisioned by the trusted bootstrap
-- Edge Function after Clerk verifies the configured owner's email.
create or replace function public.bootstrap_super_admin(
  p_issuer text,
  p_subject text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_profile_id uuid;
  v_existing_super_admin uuid;
begin
  if auth.jwt() ->> 'role' is distinct from 'service_role' then
    raise exception 'Trusted owner bootstrap required.' using errcode = '42501';
  end if;
  select identity.profile_id into v_profile_id
  from public.clerk_identities identity
  where identity.issuer = p_issuer and identity.subject = p_subject;
  if v_profile_id is null then
    raise exception 'Owner identity has not completed profile provisioning.'
      using errcode = 'P0002';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('platform-super-admin', 0)
  );
  select assignment.profile_id into v_existing_super_admin
  from public.platform_role_assignments assignment
  where assignment.role_key = 'SUPER_ADMIN'
  for update;

  if v_existing_super_admin is not null and v_existing_super_admin <> v_profile_id then
    raise exception 'A different permanent Super Admin is already configured.'
      using errcode = '23505';
  end if;

  insert into public.platform_role_assignments (
    profile_id, role_key, granted_by, is_permanent
  )
  values (v_profile_id, 'SUPER_ADMIN', null, true)
  on conflict (profile_id) do update
    set role_key = 'SUPER_ADMIN',
        granted_by = null,
        granted_at = pg_catalog.now(),
        is_permanent = true;

  if v_existing_super_admin is null then
    perform public.write_audit_event(
      v_profile_id,
      v_profile_id,
      'platform_role.super_admin_bootstrapped',
      'profile',
      v_profile_id::text,
      'Verified owner email matched the server-configured owner.',
      jsonb_build_object('issuer', p_issuer)
    );
  end if;

  return v_profile_id;
end;
$function$;

revoke all on function public.bootstrap_super_admin(text, text) from public, anon, authenticated;
grant execute on function public.bootstrap_super_admin(text, text) to service_role;
