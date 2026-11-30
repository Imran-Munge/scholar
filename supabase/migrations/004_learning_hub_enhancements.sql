-- 004_learning_hub_enhancements.sql
-- Enhancements for the complete Learning Hub (Boards, Bookmarks, Useful Votes,
-- Server-side Filtering Indexes, Admin-Curated Repeated Questions, Moderated Important Questions)

-- 1. Extend enums safely
alter type public.session_type add value if not exists 'topper_session';
alter type public.session_type add value if not exists 'mentor_session';
alter type public.session_type add value if not exists 'guidance_session';

alter type public.exam_type add value if not exists 'unit_paper';
alter type public.exam_type add value if not exists 'model_paper';

do $$ begin
  create type public.repeated_priority as enum ('extremely_repeated', 'frequently_asked', 'recently_asked');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.exam_importance as enum ('essential', 'high', 'moderate');
exception when duplicate_object then null; end $$;

-- 2. Boards table
create table if not exists public.boards (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.boards enable row level security;

drop policy if exists "Boards readable by all" on public.boards;
create policy "Boards readable by all" on public.boards
  for select using (true);

drop policy if exists "Admins manage boards" on public.boards;
create policy "Admins manage boards" on public.boards
  for all using (public.is_admin()) with check (public.is_admin());

insert into public.boards (name, code) values
  ('Autonomous / Institute Curriculum', 'AUTONOMOUS'),
  ('Visvesvaraya Technological University', 'VTU'),
  ('Anna University', 'ANNA'),
  ('Savitribai Phule Pune University', 'SPPU'),
  ('University of Mumbai', 'MU'),
  ('Dr. A.P.J. Abdul Kalam Technical University', 'AKTU')
on conflict (code) do nothing;

-- 3. Helper function for verified topper/mentor/admin check
create or replace function public.is_verified_educator_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and (
        role = 'admin'
        or (role in ('mentor', 'topper') and is_verified = true)
      )
  );
$$;

-- 4. Notes table enhancements
alter table public.notes
  add column if not exists college_id uuid references public.colleges(id) on delete set null,
  add column if not exists board_id uuid references public.boards(id) on delete set null,
  add column if not exists topic text,
  add column if not exists useful_count integer not null default 0,
  add column if not exists is_topper_recommended boolean not null default false;

create index if not exists idx_notes_college on public.notes(college_id);
create index if not exists idx_notes_board on public.notes(board_id);
create index if not exists idx_notes_unit on public.notes(unit_number);
create index if not exists idx_notes_downloads on public.notes(downloads_count desc);
create index if not exists idx_notes_useful on public.notes(useful_count desc);
create index if not exists idx_notes_created on public.notes(created_at desc);
create index if not exists idx_notes_topper_rec on public.notes(is_topper_recommended) where is_topper_recommended = true;

create or replace function public.note_moderation_flags_unchanged(
  p_note_id uuid,
  p_verified boolean,
  p_recommended boolean
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.notes
    where id = p_note_id
      and is_verified = p_verified
      and is_topper_recommended = p_recommended
  );
$$;

-- Prevent non-educators from self-marking topper_recommended or is_verified on notes
drop policy if exists "Owners or admins update notes" on public.notes;
create policy "Owners or admins update notes" on public.notes
  for update to authenticated
  using (auth.uid() = author_id or public.is_admin())
  with check (
    public.is_admin()
    or (
      auth.uid() = author_id
      and public.note_moderation_flags_unchanged(id, is_verified, is_topper_recommended)
    )
  );

-- 5. Note useful votes table (real database usefulness count)
create table if not exists public.note_useful_votes (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  unique (note_id, user_id)
);

create index if not exists idx_note_useful_votes_note on public.note_useful_votes(note_id);
create index if not exists idx_note_useful_votes_user on public.note_useful_votes(user_id);

alter table public.note_useful_votes enable row level security;

create policy "Useful votes readable by authenticated" on public.note_useful_votes
  for select to authenticated using (true);
create policy "Users insert own useful vote" on public.note_useful_votes
  for insert to authenticated with check (auth.uid() = user_id);
create policy "Users delete own useful vote" on public.note_useful_votes
  for delete to authenticated using (auth.uid() = user_id);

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
  update public.notes
  set useful_count = (
    select count(*) from public.note_useful_votes where note_id = v_note_id
  )
  where id = v_note_id;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_note_useful_votes_sync on public.note_useful_votes;
create trigger trg_note_useful_votes_sync
  after insert or delete on public.note_useful_votes
  for each row execute function public.sync_note_useful_count();

-- 6. Learning bookmarks table
create table if not exists public.learning_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('note', 'question_paper', 'unit_paper')),
  target_id uuid not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, target_type, target_id)
);

create index if not exists idx_learning_bookmarks_user on public.learning_bookmarks(user_id, target_type);

alter table public.learning_bookmarks enable row level security;

create policy "Users manage own learning bookmarks" on public.learning_bookmarks
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. Sessions table enhancements
alter table public.sessions
  add column if not exists branch_id uuid references public.branches(id) on delete set null,
  add column if not exists semester_id uuid references public.semesters(id) on delete set null,
  add column if not exists instructor_name text,
  add column if not exists session_date date,
  add column if not exists start_time time,
  add column if not exists end_time time,
  add column if not exists google_classroom_url text,
  add column if not exists is_published boolean not null default true;

create index if not exists idx_sessions_filters on public.sessions(is_published, status, session_type, branch_id, semester_id, subject_id);
create index if not exists idx_sessions_date on public.sessions(session_date asc, start_time asc);

-- Refine sessions RLS: students see published only; admins see/manage all; verified mentors/toppers can manage their own
drop policy if exists "Sessions readable by authenticated" on public.sessions;
create policy "Published sessions readable by authenticated" on public.sessions
  for select to authenticated
  using (is_published = true or public.is_admin() or auth.uid() = host_id);

-- 8. Question Papers enhancements
alter table public.question_papers
  add column if not exists college_id uuid references public.colleges(id) on delete set null,
  add column if not exists board_id uuid references public.boards(id) on delete set null,
  add column if not exists unit_number integer check (unit_number is null or (unit_number >= 1 and unit_number <= 10)),
  add column if not exists exam_session text,
  add column if not exists downloads_count integer not null default 0;

create index if not exists idx_question_papers_filters
  on public.question_papers(board_id, college_id, branch_id, semester_id, subject_id, exam_year desc, exam_type);

drop policy if exists "Owners or admins update question papers" on public.question_papers;
create policy "Owners or admins update question papers" on public.question_papers
  for update to authenticated
  using (auth.uid() = uploaded_by or public.is_admin());

-- 9. Unit Papers enhancements
alter table public.unit_papers
  add column if not exists college_id uuid references public.colleges(id) on delete set null,
  add column if not exists board_id uuid references public.boards(id) on delete set null,
  add column if not exists downloads_count integer not null default 0;

create index if not exists idx_unit_papers_filters
  on public.unit_papers(branch_id, semester_id, subject_id, unit_number);

drop policy if exists "Owners or admins update unit papers" on public.unit_papers;
create policy "Owners or admins update unit papers" on public.unit_papers
  for update to authenticated
  using (auth.uid() = uploaded_by or public.is_admin());

-- 10. Repeated Questions (Admin-curated only!)
alter table public.repeated_questions
  add column if not exists exam_type public.exam_type not null default 'previous_year',
  add column if not exists priority public.repeated_priority not null default 'frequently_asked';

create index if not exists idx_repeated_questions_filters
  on public.repeated_questions(subject_id, unit_number, priority, exam_type, frequency_count desc);

drop policy if exists "Users add repeated questions" on public.repeated_questions;
drop policy if exists "Owners or admins update repeated questions" on public.repeated_questions;
drop policy if exists "Owners or admins delete repeated questions" on public.repeated_questions;

create policy "Only admins insert repeated questions" on public.repeated_questions
  for insert to authenticated
  with check (public.is_admin() and auth.uid() = added_by);

create policy "Only admins update repeated questions" on public.repeated_questions
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Only admins delete repeated questions" on public.repeated_questions
  for delete to authenticated
  using (public.is_admin());

-- 11. Important Questions (Moderated / Verified Topper, Verified Mentor, or Admin approval)
alter table public.important_questions
  add column if not exists exam_importance public.exam_importance not null default 'high',
  add column if not exists reference_url text,
  add column if not exists is_approved boolean not null default false,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null;

create index if not exists idx_important_questions_filters
  on public.important_questions(is_approved, subject_id, unit_number, difficulty, exam_importance);

drop policy if exists "Important questions readable by authenticated" on public.important_questions;
drop policy if exists "Users add important questions" on public.important_questions;
drop policy if exists "Owners or admins update important questions" on public.important_questions;
drop policy if exists "Owners or admins delete important questions" on public.important_questions;

create policy "Approved or own important questions readable" on public.important_questions
  for select to authenticated
  using (is_approved = true or auth.uid() = added_by or public.is_admin());

create policy "Users submit important questions with approval gated" on public.important_questions
  for insert to authenticated
  with check (
    auth.uid() = added_by
    and (
      is_approved = false
      or public.is_verified_educator_or_admin()
    )
  );

create policy "Verified educators or admins moderate important questions" on public.important_questions
  for update to authenticated
  using (
    public.is_admin()
    or public.is_verified_educator_or_admin()
    or (auth.uid() = added_by and is_approved = false)
  )
  with check (
    public.is_admin()
    or public.is_verified_educator_or_admin()
    or (auth.uid() = added_by and is_approved = false)
  );

create policy "Owners or admins delete important questions" on public.important_questions
  for delete to authenticated
  using (auth.uid() = added_by or public.is_admin());

-- 12. Safe download counter RPCs (server-side atomic increment)
create or replace function public.increment_note_downloads(p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.notes
  set downloads_count = downloads_count + 1
  where id = p_note_id;
end;
$$;

create or replace function public.increment_question_paper_downloads(p_paper_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.question_papers
  set downloads_count = downloads_count + 1
  where id = p_paper_id;
end;
$$;

create or replace function public.increment_unit_paper_downloads(p_paper_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.unit_papers
  set downloads_count = downloads_count + 1
  where id = p_paper_id;
end;
$$;
