-- Use Supabase's native Clerk third-party JWT verification while keeping the
-- existing UUID profile keys and every dependent foreign key unchanged.
-- Existing identities are deliberately not linked by email; legacy linking
-- must be performed by an administrator after independently verifying ownership.

create table if not exists public.clerk_identities (
  issuer text not null check (length(issuer) between 1 and 512),
  subject text not null check (length(subject) between 1 and 255),
  profile_id uuid not null unique
    references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (issuer, subject)
);

alter table public.clerk_identities enable row level security;
revoke all on public.clerk_identities from public, anon, authenticated;

-- Clerk user IDs are opaque strings, not UUIDs. Removing this foreign key
-- preserves all existing profile IDs and child rows while allowing new Clerk
-- profiles to retain the application's UUID-based data model.
do $migration$
declare
  v_constraint text;
begin
  for v_constraint in
    select constraint_row.conname
    from pg_catalog.pg_constraint constraint_row
    where constraint_row.conrelid = 'public.profiles'::regclass
      and constraint_row.confrelid = 'auth.users'::regclass
      and constraint_row.contype = 'f'
  loop
    execute format(
      'alter table public.profiles drop constraint %I',
      v_constraint
    );
  end loop;
end;
$migration$;

alter table public.profiles alter column email drop not null;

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
  limit 1;
$function$;

revoke all on function public.current_profile_id() from public, anon;
grant execute on function public.current_profile_id() to authenticated;

create or replace function public.ensure_clerk_profile(
  p_name text,
  p_username text,
  p_board_id uuid default null,
  p_college_id uuid default null,
  p_course_id uuid default null,
  p_year_id uuid default null,
  p_semester_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_issuer text := auth.jwt() ->> 'iss';
  v_subject text := auth.jwt() ->> 'sub';
  v_profile_id uuid;
  v_username_base text;
  v_username text;
begin
  if auth.jwt() ->> 'role' is distinct from 'authenticated'
     or v_issuer is null
     or v_subject is null
     or length(v_subject) > 255 then
    raise exception 'A verified Clerk session is required.'
      using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('clerk:' || v_issuer || ':' || v_subject, 0)
  );

  select clerk_identity.profile_id
  into v_profile_id
  from public.clerk_identities clerk_identity
  where clerk_identity.issuer = v_issuer
    and clerk_identity.subject = v_subject;

  if v_profile_id is not null then
    return v_profile_id;
  end if;

  v_username_base := pg_catalog.left(
    pg_catalog.regexp_replace(
      pg_catalog.lower(coalesce(nullif(pg_catalog.btrim(p_username), ''), 'student')),
      '[^a-z0-9_]+',
      '_',
      'g'
    ),
    23
  );
  if pg_catalog.length(v_username_base) < 3 then
    v_username_base := 'student';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('username:' || v_username_base, 0)
  );

  if exists (
    select 1
    from public.profiles profile
    where profile.username = v_username_base
  ) then
    v_username := pg_catalog.left(v_username_base, 14) || '_' || pg_catalog.substr(pg_catalog.md5(v_issuer || ':' || v_subject), 1, 8);
  else
    v_username := v_username_base;
  end if;

  insert into public.profiles (
    id,
    name,
    username,
    email,
    role,
    board_id,
    college_id,
    course_id,
    branch_id,
    year_id,
    semester_id
  )
  values (
    pg_catalog.gen_random_uuid(),
    coalesce(nullif(pg_catalog.btrim(p_name), ''), 'Student'),
    v_username,
    null,
    'student',
    p_board_id,
    p_college_id,
    p_course_id,
    p_course_id,
    p_year_id,
    p_semester_id
  )
  returning id into v_profile_id;

  insert into public.clerk_identities (issuer, subject, profile_id)
  values (v_issuer, v_subject, v_profile_id);

  return v_profile_id;
end;
$function$;

revoke all on function public.ensure_clerk_profile(text, text, uuid, uuid, uuid, uuid, uuid)
  from public, anon;
grant execute on function public.ensure_clerk_profile(text, text, uuid, uuid, uuid, uuid, uuid)
  to authenticated;

-- Provisioning is performed only by the verified-identity RPC. In particular,
-- a client cannot choose its profile UUID, role, points, or verification state.
drop policy if exists "Users insert own profile" on public.profiles;
revoke insert on public.profiles from public, anon, authenticated;

create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $function$
  select profile.role
  from public.profiles profile
  where profile.id = public.current_profile_id();
$function$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles profile
    where profile.id = public.current_profile_id()
      and profile.role = 'admin'
  );
$function$;

create or replace function public.is_mentor_or_higher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles profile
    where profile.id = public.current_profile_id()
      and profile.role in ('mentor', 'topper', 'admin')
  );
$function$;

create or replace function public.is_blocked_pair(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.current_profile_id() is not null
    and public.current_profile_id() in (user_a, user_b)
    and exists (
      select 1
      from public.blocks
      where (blocker_id = user_a and blocked_id = user_b)
         or (blocker_id = user_b and blocked_id = user_a)
    );
$function$;

create or replace function public.is_verified_educator_or_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles profile
    where profile.id = public.current_profile_id()
      and (
        profile.role = 'admin'
        or (profile.role in ('mentor', 'topper') and profile.is_verified)
      )
  );
$function$;

revoke all on function public.current_user_role() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_mentor_or_higher() from public, anon;
revoke all on function public.is_blocked_pair(uuid, uuid) from public, anon;
revoke all on function public.is_verified_educator_or_admin() from public, anon;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_mentor_or_higher() to authenticated;
grant execute on function public.is_blocked_pair(uuid, uuid) to authenticated;
grant execute on function public.is_verified_educator_or_admin() to authenticated;

create or replace function public.increment_note_downloads(p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if public.current_profile_id() is null then
    raise exception 'Authentication required.';
  end if;
  perform pg_catalog.set_config('app.bypass_learning_column_lock', 'on', true);
  update public.notes
  set downloads_count = downloads_count + 1
  where id = p_note_id;
  perform pg_catalog.set_config('app.bypass_learning_column_lock', 'off', true);
end;
$function$;

create or replace function public.increment_question_paper_downloads(p_paper_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if public.current_profile_id() is null then
    raise exception 'Authentication required.';
  end if;
  perform pg_catalog.set_config('app.bypass_learning_column_lock', 'on', true);
  update public.question_papers
  set downloads_count = downloads_count + 1
  where id = p_paper_id;
  perform pg_catalog.set_config('app.bypass_learning_column_lock', 'off', true);
end;
$function$;

create or replace function public.increment_unit_paper_downloads(p_paper_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if public.current_profile_id() is null then
    raise exception 'Authentication required.';
  end if;
  perform pg_catalog.set_config('app.bypass_learning_column_lock', 'on', true);
  update public.unit_papers
  set downloads_count = downloads_count + 1
  where id = p_paper_id;
  perform pg_catalog.set_config('app.bypass_learning_column_lock', 'off', true);
end;
$function$;

create or replace function public.grade_quiz_attempt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_question record;
  v_answer_text text;
  v_answer integer;
  v_score integer := 0;
  v_total_marks integer := 0;
begin
  if public.current_profile_id() is null
     or public.current_profile_id() <> new.user_id then
    raise exception 'You can only submit your own quiz attempt.';
  end if;

  if pg_catalog.jsonb_typeof(new.answers) is distinct from 'object' then
    raise exception 'Quiz answers must be an object.';
  end if;

  if not exists (
    select 1 from public.quizzes
    where id = new.quiz_id and is_published = true
  ) then
    raise exception 'This quiz is not available.';
  end if;

  if exists (
    select 1 from public.quizzes
    where id = new.quiz_id and created_by = public.current_profile_id()
  ) then
    raise exception 'You cannot earn points by attempting your own quiz.';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_each(new.answers) answer
    where not exists (
      select 1 from public.quiz_questions question
      where question.id::text = answer.key and question.quiz_id = new.quiz_id
    )
  ) then
    raise exception 'Answers contain a question outside this quiz.';
  end if;

  for v_question in
    select id, options, correct_option_index, marks
    from public.quiz_questions
    where quiz_id = new.quiz_id
  loop
    if v_question.correct_option_index < 0
       or v_question.correct_option_index >= pg_catalog.cardinality(v_question.options) then
      raise exception 'A quiz question has an invalid answer key.';
    end if;

    v_total_marks := v_total_marks + v_question.marks;

    if new.answers ? v_question.id::text then
      v_answer_text := new.answers ->> v_question.id::text;
      if v_answer_text is null or v_answer_text = '' or v_answer_text ~ '[^0-9]' then
        raise exception 'Each answer must be a valid option index.';
      end if;

      v_answer := v_answer_text::integer;
      if v_answer < 0 or v_answer >= pg_catalog.cardinality(v_question.options) then
        raise exception 'An answer is outside the available options.';
      end if;

      if v_answer = v_question.correct_option_index then
        v_score := v_score + v_question.marks;
      end if;
    end if;
  end loop;

  new.score := v_score;
  new.total_marks := v_total_marks;
  new.completed_at := pg_catalog.timezone('utc', pg_catalog.now());
  return new;
end;
$function$;

-- Migrate every installed public/storage RLS expression, including policies
-- introduced by later schema migrations, without changing its authorization
-- logic or target roles.
do $policies$
declare
  v_policy record;
  v_statement text;
begin
  for v_policy in
    select schemaname, tablename, policyname, qual, with_check
    from pg_catalog.pg_policies
    where schemaname in ('public', 'storage')
      and (
        coalesce(qual, '') like '%auth.uid()%'
        or coalesce(with_check, '') like '%auth.uid()%'
      )
  loop
    v_statement := format(
      'alter policy %I on %I.%I',
      v_policy.policyname,
      v_policy.schemaname,
      v_policy.tablename
    );
    if v_policy.qual is not null then
      v_statement := v_statement || format(
        ' using (%s)',
        replace(v_policy.qual, 'auth.uid()', '(select public.current_profile_id())')
      );
    end if;
    if v_policy.with_check is not null then
      v_statement := v_statement || format(
        ' with check (%s)',
        replace(v_policy.with_check, 'auth.uid()', '(select public.current_profile_id())')
      );
    end if;
    execute v_statement;
  end loop;
end;
$policies$;

do $validation$
begin
  if exists (
    select 1
    from pg_catalog.pg_policies
    where schemaname in ('public', 'storage')
      and (
        coalesce(qual, '') like '%auth.uid()%'
        or coalesce(with_check, '') like '%auth.uid()%'
      )
  ) then
    raise exception 'Clerk migration left an auth.uid() reference in an RLS policy.';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_proc routine
    join pg_catalog.pg_namespace routine_schema on routine_schema.oid = routine.pronamespace
    where routine_schema.nspname in ('public', 'storage')
      and routine.prosrc like '%auth.uid()%'
  ) then
    raise exception 'Clerk migration left an auth.uid() reference in a public/storage routine.';
  end if;
end;
$validation$;
