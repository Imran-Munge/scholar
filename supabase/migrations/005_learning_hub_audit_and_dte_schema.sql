-- 005_learning_hub_audit_and_dte_schema.sql
-- Part A: End-to-End Learning Hub Security, Storage, Moderation & Counter Hardening
-- Part B: Multi-State/Multi-Board Academic Reference Architecture (First Dataset: Maharashtra DTE Diploma / Polytechnic)

-- ============================================================================
-- PART A: LEARNING HUB AUDIT & SECURITY FIXES
-- ============================================================================

-- 1. Enforce strict 15 MB upload limit & safe MIME allowlist on learning buckets
update storage.buckets
set
  file_size_limit = 15728640,
  allowed_mime_types = array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
where id in ('notes', 'question-papers');

-- Allow admins to delete moderated user files from storage buckets
drop policy if exists "Owners delete own storage files" on storage.objects;
drop policy if exists "Owners or admins delete storage files" on storage.objects;
create policy "Owners or admins delete storage files"
  on storage.objects for delete to authenticated
  using (
    bucket_id in (
      'profile-images',
      'notes',
      'question-papers',
      'resources',
      'certificates',
      'verification-proofs',
      'project-images'
    )
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

-- 2. Harden counter & moderation columns against direct client update tampering
create or replace function public.sync_note_useful_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note_id uuid;
begin
  v_note_id := coalesce(new.note_id, old.note_id);
  perform set_config('app.bypass_learning_column_lock', 'on', true);
  update public.notes
  set useful_count = (
    select count(*) from public.note_useful_votes where note_id = v_note_id
  )
  where id = v_note_id;
  perform set_config('app.bypass_learning_column_lock', 'off', true);
  return coalesce(new, old);
end;
$$;

create or replace function public.increment_note_downloads(p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  perform set_config('app.bypass_learning_column_lock', 'on', true);
  update public.notes
  set downloads_count = downloads_count + 1
  where id = p_note_id;
  perform set_config('app.bypass_learning_column_lock', 'off', true);
end;
$$;

create or replace function public.increment_question_paper_downloads(p_paper_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  perform set_config('app.bypass_learning_column_lock', 'on', true);
  update public.question_papers
  set downloads_count = downloads_count + 1
  where id = p_paper_id;
  perform set_config('app.bypass_learning_column_lock', 'off', true);
end;
$$;

create or replace function public.increment_unit_paper_downloads(p_paper_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  perform set_config('app.bypass_learning_column_lock', 'on', true);
  update public.unit_papers
  set downloads_count = downloads_count + 1
  where id = p_paper_id;
  perform set_config('app.bypass_learning_column_lock', 'off', true);
end;
$$;

revoke all on function public.increment_note_downloads(uuid) from public;
grant execute on function public.increment_note_downloads(uuid) to authenticated;

revoke all on function public.increment_question_paper_downloads(uuid) from public;
grant execute on function public.increment_question_paper_downloads(uuid) to authenticated;

revoke all on function public.increment_unit_paper_downloads(uuid) from public;
grant execute on function public.increment_unit_paper_downloads(uuid) to authenticated;

create or replace function public.protect_notes_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('app.bypass_learning_column_lock', true) = 'on' or public.is_admin() then
    return new;
  end if;

  if new.author_id is distinct from old.author_id
     or new.downloads_count is distinct from old.downloads_count
     or new.useful_count is distinct from old.useful_count
     or new.is_verified is distinct from old.is_verified
     or new.is_topper_recommended is distinct from old.is_topper_recommended then
    raise exception 'Protected note counters or moderation flags cannot be modified directly.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_notes_protect_columns on public.notes;
create trigger trg_notes_protect_columns
  before update on public.notes
  for each row execute function public.protect_notes_columns();

create or replace function public.protect_question_papers_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('app.bypass_learning_column_lock', true) = 'on' or public.is_admin() then
    return new;
  end if;

  if new.uploaded_by is distinct from old.uploaded_by
     or new.downloads_count is distinct from old.downloads_count
     or new.is_verified is distinct from old.is_verified then
    raise exception 'Protected question paper counters or verification flags cannot be modified directly.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_question_papers_protect_columns on public.question_papers;
create trigger trg_question_papers_protect_columns
  before update on public.question_papers
  for each row execute function public.protect_question_papers_columns();

create or replace function public.protect_unit_papers_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('app.bypass_learning_column_lock', true) = 'on' or public.is_admin() then
    return new;
  end if;

  if new.uploaded_by is distinct from old.uploaded_by
     or new.downloads_count is distinct from old.downloads_count then
    raise exception 'Protected unit paper counters cannot be modified directly.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_unit_papers_protect_columns on public.unit_papers;
create trigger trg_unit_papers_protect_columns
  before update on public.unit_papers
  for each row execute function public.protect_unit_papers_columns();

drop policy if exists "Owners or admins update question papers" on public.question_papers;
create policy "Owners or admins update question papers" on public.question_papers
  for update to authenticated
  using (auth.uid() = uploaded_by or public.is_admin())
  with check (auth.uid() = uploaded_by or public.is_admin());

drop policy if exists "Owners or admins update unit papers" on public.unit_papers;
create policy "Owners or admins update unit papers" on public.unit_papers
  for update to authenticated
  using (auth.uid() = uploaded_by or public.is_admin())
  with check (auth.uid() = uploaded_by or public.is_admin());

-- 3. Fix Important Questions RLS:
--    a) Verified toppers/mentors & admins can view pending submissions for moderation
--    b) Non-admin users can NEVER self-approve their own submissions
drop policy if exists "Approved or own important questions readable" on public.important_questions;
create policy "Approved or moderated important questions readable" on public.important_questions
  for select to authenticated
  using (
    is_approved = true
    or auth.uid() = added_by
    or public.is_verified_educator_or_admin()
  );

drop policy if exists "Users submit important questions with approval gated" on public.important_questions;
create policy "Users submit important questions without self approval" on public.important_questions
  for insert to authenticated
  with check (
    auth.uid() = added_by
    and (
      public.is_admin()
      or (is_approved = false and approved_by is null)
    )
  );

drop policy if exists "Verified educators or admins moderate important questions" on public.important_questions;
create policy "Peer moderators or admins update important questions" on public.important_questions
  for update to authenticated
  using (
    public.is_admin()
    or (public.is_verified_educator_or_admin() and added_by <> auth.uid())
    or (auth.uid() = added_by and is_approved = false)
  )
  with check (
    public.is_admin()
    or (
      public.is_verified_educator_or_admin()
      and added_by <> auth.uid()
      and (
        (is_approved = true and approved_by = auth.uid())
        or (is_approved = false and approved_by is null)
      )
    )
    or (auth.uid() = added_by and is_approved = false and approved_by is null)
  );

-- 4. Explicit with_check on sessions updates
drop policy if exists "Hosts or admins update sessions" on public.sessions;
create policy "Hosts or admins update sessions" on public.sessions
  for update to authenticated
  using (auth.uid() = host_id or public.is_admin())
  with check (auth.uid() = host_id or public.is_admin());

-- 5. Prevent duplicate open reports from the same user for the same item
drop policy if exists "Authenticated users create reports" on public.reports;
create policy "Authenticated users create reports" on public.reports
  for insert to authenticated
  with check (auth.uid() = reporter_id and status = 'open');

create unique index if not exists idx_reports_unique_open
  on public.reports(reporter_id, target_type, target_id)
  where status = 'open';

-- ============================================================================
-- PART B: OFFICIAL ACADEMIC REFERENCE DATA SCHEMA (DTE MAHARASHTRA & MULTI-BOARD)
-- ============================================================================

-- 1. Boards (multi-state / multi-board capable)
alter table public.boards
  add column if not exists state text,
  add column if not exists country text not null default 'India',
  add column if not exists is_active boolean not null default true;

create index if not exists idx_boards_active_state on public.boards(is_active, state, name);

-- 2. Colleges (keyed by official institute code, linked to board_id)
alter table public.colleges
  add column if not exists board_id uuid references public.boards(id) on delete set null,
  add column if not exists code text,
  add column if not exists district text,
  add column if not exists type text,
  add column if not exists is_active boolean not null default true;

alter table public.colleges drop constraint if exists colleges_name_key;

create unique index if not exists idx_colleges_code_unique
  on public.colleges(code)
  where code is not null;

create index if not exists idx_colleges_board_active on public.colleges(board_id, is_active);
create index if not exists idx_colleges_district on public.colleges(district);
create index if not exists idx_colleges_city on public.colleges(city);
create index if not exists idx_colleges_name on public.colleges(name);

-- 3. Branches / Courses (diploma departments)
alter table public.branches
  add column if not exists short_name text,
  add column if not exists category text,
  add column if not exists is_active boolean not null default true;

alter table public.branches drop constraint if exists branches_name_key;

alter table public.branches
  alter column degree_type set default 'Diploma';

update public.branches
set short_name = code
where short_name is null;

create index if not exists idx_branches_active_category on public.branches(is_active, category, name);

-- 4. College-Course Offerings Mapping (actual college-to-course relationships only)
create table if not exists public.college_courses (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  course_id uuid not null references public.branches(id) on delete cascade,
  duration_years integer not null default 3 check (duration_years >= 1 and duration_years <= 5),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  unique (college_id, course_id)
);

create index if not exists idx_college_courses_college on public.college_courses(college_id, is_active);
create index if not exists idx_college_courses_course on public.college_courses(course_id, is_active);

alter table public.college_courses enable row level security;

drop policy if exists "College courses readable by all" on public.college_courses;
create policy "College courses readable by all" on public.college_courses
  for select using (true);

drop policy if exists "Admins manage college courses" on public.college_courses;
create policy "Admins manage college courses" on public.college_courses
  for all using (public.is_admin()) with check (public.is_admin());

-- 5. Diploma Years (supports 3-year structure + lateral entry compatibility)
create table if not exists public.diploma_years (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  year_number integer not null unique check (year_number >= 1 and year_number <= 4),
  duration_label text not null,
  is_lateral_entry boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.diploma_years enable row level security;

drop policy if exists "Diploma years readable by all" on public.diploma_years;
create policy "Diploma years readable by all" on public.diploma_years
  for select using (true);

drop policy if exists "Admins manage diploma years" on public.diploma_years;
create policy "Admins manage diploma years" on public.diploma_years
  for all using (public.is_admin()) with check (public.is_admin());

insert into public.diploma_years (name, year_number, duration_label, is_lateral_entry, is_active) values
  ('First Year', 1, 'Year 1 (Semesters 1–2)', false, true),
  ('Second Year', 2, 'Year 2 (Semesters 3–4)', false, true),
  ('Third Year', 3, 'Year 3 (Semesters 5–6)', false, true)
on conflict (year_number) do update
  set name = excluded.name,
      duration_label = excluded.duration_label,
      is_active = excluded.is_active;

-- 6. Semesters mapped to Diploma Years (1-2 -> First Year, 3-4 -> Second Year, 5-6 -> Third Year)
alter table public.semesters
  add column if not exists year_id uuid references public.diploma_years(id) on delete set null,
  add column if not exists semester_number integer,
  add column if not exists name text,
  add column if not exists is_active boolean not null default true;

create or replace function public.sync_semester_fields()
returns trigger
language plpgsql
as $$
begin
  if new.number is null and new.semester_number is not null then
    new.number := new.semester_number;
  elsif new.semester_number is null and new.number is not null then
    new.semester_number := new.number;
  end if;

  if (new.label is null or trim(new.label) = '') and new.name is not null then
    new.label := new.name;
  elsif (new.name is null or trim(new.name) = '') and new.label is not null then
    new.name := new.label;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_semesters_sync_fields on public.semesters;
create trigger trg_semesters_sync_fields
  before insert or update on public.semesters
  for each row execute function public.sync_semester_fields();

insert into public.semesters (number, semester_number, label, name, year_id, is_active)
select
  v.num,
  v.num,
  v.lbl,
  v.lbl,
  dy.id,
  true
from (values
  (1, 'Semester 1', 1),
  (2, 'Semester 2', 1),
  (3, 'Semester 3', 2),
  (4, 'Semester 4', 2),
  (5, 'Semester 5', 3),
  (6, 'Semester 6', 3)
) as v(num, lbl, yr_num)
join public.diploma_years dy on dy.year_number = v.yr_num
on conflict (number) do update
  set semester_number = excluded.semester_number,
      label = excluded.label,
      name = excluded.name,
      year_id = excluded.year_id,
      is_active = true;

-- Deactivate non-diploma semesters (> 6) non-destructively if present from earlier seed
update public.semesters
set is_active = false
where number > 6;

create index if not exists idx_semesters_year_active on public.semesters(year_id, is_active, number);

-- 7. Subjects linked cleanly to board_id, branch_id (course), semester_id
alter table public.subjects
  add column if not exists board_id uuid references public.boards(id) on delete set null,
  add column if not exists is_active boolean not null default true;

create index if not exists idx_subjects_board_branch_sem
  on public.subjects(board_id, branch_id, semester_id, is_active);

-- 8. Profiles updated to store board_id, college_id, course_id (synced with branch_id), year_id, semester_id
alter table public.profiles
  add column if not exists board_id uuid references public.boards(id) on delete set null,
  add column if not exists course_id uuid references public.branches(id) on delete set null,
  add column if not exists year_id uuid references public.diploma_years(id) on delete set null;

create index if not exists idx_profiles_board_course_year
  on public.profiles(board_id, college_id, course_id, year_id, semester_id);

-- Non-destructive backfill for any existing profiles
update public.profiles p
set
  course_id = coalesce(p.course_id, p.branch_id),
  year_id = coalesce(
    p.year_id,
    (select s.year_id from public.semesters s where s.id = p.semester_id)
  ),
  board_id = coalesce(
    p.board_id,
    (select c.board_id from public.colleges c where c.id = p.college_id)
  )
where p.course_id is null or p.year_id is null or p.board_id is null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_base_username text;
  v_username text;
  v_avatar_url text;
  v_board_id uuid;
  v_college_id uuid;
  v_course_id uuid;
  v_branch_id uuid;
  v_year_id uuid;
  v_semester_id uuid;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(new.email, '@', 1)
  );

  v_base_username := lower(
    regexp_replace(
      coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
        split_part(new.email, '@', 1)
      ),
      '[^a-z0-9_]+',
      '_',
      'g'
    )
  );
  if length(v_base_username) < 3 then
    v_base_username := 'user_' || substr(new.id::text, 1, 6);
  end if;

  if exists (select 1 from public.profiles where username = v_base_username and id <> new.id) then
    v_username := left(v_base_username, 23) || '_' || substr(new.id::text, 1, 6);
  else
    v_username := left(v_base_username, 30);
  end if;

  v_avatar_url := nullif(
    trim(coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')),
    ''
  );

  begin v_board_id := nullif(new.raw_user_meta_data ->> 'board_id', '')::uuid;
  exception when others then v_board_id := null; end;

  begin v_college_id := nullif(new.raw_user_meta_data ->> 'college_id', '')::uuid;
  exception when others then v_college_id := null; end;

  begin v_course_id := nullif(coalesce(new.raw_user_meta_data ->> 'course_id', new.raw_user_meta_data ->> 'branch_id'), '')::uuid;
  exception when others then v_course_id := null; end;

  v_branch_id := v_course_id;

  begin v_year_id := nullif(new.raw_user_meta_data ->> 'year_id', '')::uuid;
  exception when others then v_year_id := null; end;

  begin v_semester_id := nullif(new.raw_user_meta_data ->> 'semester_id', '')::uuid;
  exception when others then v_semester_id := null; end;

  insert into public.profiles (
    id, name, username, email, role, avatar_url,
    board_id, college_id, course_id, branch_id, year_id, semester_id
  )
  values (
    new.id, v_name, v_username, new.email, 'student', v_avatar_url,
    v_board_id, v_college_id, v_course_id, v_branch_id, v_year_id, v_semester_id
  )
  on conflict (id) do update
    set name = excluded.name,
        email = excluded.email,
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
        board_id = coalesce(excluded.board_id, public.profiles.board_id),
        college_id = coalesce(excluded.college_id, public.profiles.college_id),
        course_id = coalesce(excluded.course_id, public.profiles.course_id),
        branch_id = coalesce(excluded.branch_id, public.profiles.branch_id),
        year_id = coalesce(excluded.year_id, public.profiles.year_id),
        semester_id = coalesce(excluded.semester_id, public.profiles.semester_id);

  return new;
end;
$$;
