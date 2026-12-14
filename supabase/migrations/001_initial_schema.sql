-- 001_initial_schema.sql
-- Complete PostgreSQL schema for Backbench on Supabase

create extension if not exists "pgcrypto";

-- Enum types
do $$ begin
  create type public.user_role as enum ('student', 'mentor', 'topper', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.session_type as enum ('lecture', 'live_session', 'mentorship');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.session_status as enum ('upcoming', 'live', 'recorded', 'completed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.exam_type as enum ('previous_year', 'midterm', 'endterm');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.difficulty_level as enum ('easy', 'medium', 'hard');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.work_mode as enum ('remote', 'onsite', 'hybrid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.hackathon_mode as enum ('online', 'offline', 'hybrid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.project_status as enum ('idea', 'in_progress', 'completed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.request_status as enum ('pending', 'accepted', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.verification_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.post_type as enum ('discussion', 'question', 'resource', 'announcement');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.study_status as enum ('pending', 'in_progress', 'completed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.study_priority as enum ('low', 'medium', 'high');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.resource_type as enum ('book', 'cheatsheet', 'syllabus', 'tool');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_status as enum ('open', 'reviewed', 'resolved');
exception when duplicate_object then null; end $$;

-- Updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. colleges
create table if not exists public.colleges (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  short_name text,
  city text,
  state text,
  website_url text,
  created_at timestamptz not null default timezone('utc', now())
);

-- 2. branches
create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  degree_type text not null default 'B.Tech',
  created_at timestamptz not null default timezone('utc', now())
);

-- 3. semesters
create table if not exists public.semesters (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique check (number >= 1 and number <= 12),
  label text not null unique,
  created_at timestamptz not null default timezone('utc', now())
);

-- 4. profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  username text not null unique,
  email text not null unique,
  role public.user_role not null default 'student',
  college_id uuid references public.colleges(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  headline text,
  bio text,
  avatar_path text,
  avatar_url text,
  github_url text,
  linkedin_url text,
  portfolio_url text,
  points integer not null default 0,
  is_verified boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_profiles_username on public.profiles(username);
create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_college_branch_sem on public.profiles(college_id, branch_id, semester_id);
create index if not exists idx_profiles_points on public.profiles(points desc);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 5. subjects
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete cascade,
  semester_id uuid references public.semesters(id) on delete cascade,
  name text not null,
  code text not null,
  credits integer not null default 4,
  created_at timestamptz not null default timezone('utc', now()),
  unique (branch_id, semester_id, code)
);

create index if not exists idx_subjects_branch_sem on public.subjects(branch_id, semester_id);

-- 6. notes
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  subject_id uuid references public.subjects(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  unit_number integer check (unit_number is null or (unit_number >= 1 and unit_number <= 10)),
  file_path text not null,
  file_url text not null,
  file_name text not null,
  file_size bigint,
  is_verified boolean not null default false,
  downloads_count integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notes_subject on public.notes(subject_id);
create index if not exists idx_notes_branch_sem on public.notes(branch_id, semester_id);
create index if not exists idx_notes_author on public.notes(author_id);

drop trigger if exists trg_notes_updated_at on public.notes;
create trigger trg_notes_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

-- 7. sessions
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  host_id uuid not null references public.profiles(id) on delete cascade,
  session_type public.session_type not null default 'live_session',
  subject_id uuid references public.subjects(id) on delete set null,
  scheduled_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes > 0),
  meeting_url text,
  video_url text,
  status public.session_status not null default 'upcoming',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_sessions_type_status on public.sessions(session_type, status);
create index if not exists idx_sessions_scheduled_at on public.sessions(scheduled_at asc);

drop trigger if exists trg_sessions_updated_at on public.sessions;
create trigger trg_sessions_updated_at
  before update on public.sessions
  for each row execute function public.set_updated_at();

-- 8. question_papers
create table if not exists public.question_papers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject_id uuid references public.subjects(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  exam_year integer not null check (exam_year >= 1990 and exam_year <= 2100),
  exam_type public.exam_type not null default 'previous_year',
  file_path text not null,
  file_url text not null,
  file_name text not null,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  is_verified boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_question_papers_type_year on public.question_papers(exam_type, exam_year desc);
create index if not exists idx_question_papers_subject on public.question_papers(subject_id);

-- 9. unit_papers
create table if not exists public.unit_papers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject_id uuid references public.subjects(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  unit_number integer not null check (unit_number >= 1 and unit_number <= 10),
  file_path text not null,
  file_url text not null,
  file_name text not null,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_unit_papers_subject_unit on public.unit_papers(subject_id, unit_number);

-- 10. repeated_questions
create table if not exists public.repeated_questions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid references public.subjects(id) on delete set null,
  unit_number integer check (unit_number is null or (unit_number >= 1 and unit_number <= 10)),
  question_text text not null,
  answer_summary text,
  frequency_count integer not null default 2 check (frequency_count >= 1),
  years_asked text[] not null default '{}',
  added_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_repeated_questions_subject on public.repeated_questions(subject_id, frequency_count desc);

-- 11. important_questions
create table if not exists public.important_questions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid references public.subjects(id) on delete set null,
  unit_number integer check (unit_number is null or (unit_number >= 1 and unit_number <= 10)),
  question_text text not null,
  marks_weightage integer not null default 5 check (marks_weightage >= 1),
  difficulty public.difficulty_level not null default 'medium',
  solution_notes text,
  added_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_important_questions_subject on public.important_questions(subject_id);

-- 12. internships
create table if not exists public.internships (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  company text not null,
  location text not null,
  stipend text,
  duration text,
  mode public.work_mode not null default 'remote',
  apply_url text not null,
  deadline date,
  description text,
  posted_by uuid not null references public.profiles(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_internships_active_deadline on public.internships(is_active, deadline);

-- 13. hackathons
create table if not exists public.hackathons (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  organizer text not null,
  mode public.hackathon_mode not null default 'online',
  prize_pool text,
  start_date date not null,
  end_date date not null,
  registration_deadline date,
  registration_url text not null,
  description text,
  posted_by uuid not null references public.profiles(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_hackathons_active_dates on public.hackathons(is_active, start_date);

-- 14. projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  tagline text not null,
  description text not null,
  tech_stack text[] not null default '{}',
  repo_url text,
  live_url text,
  image_path text,
  image_url text,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  looking_for_teammates boolean not null default false,
  status public.project_status not null default 'in_progress',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_projects_owner on public.projects(owner_id);
create index if not exists idx_projects_status on public.projects(status, created_at desc);

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- 15. teams
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete set null,
  name text not null,
  description text not null,
  lead_id uuid not null references public.profiles(id) on delete cascade,
  max_members integer not null default 4 check (max_members >= 2 and max_members <= 20),
  roles_needed text[] not null default '{}',
  is_open boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_teams_lead_open on public.teams(lead_id, is_open);

-- 16. team_join_requests
create table if not exists public.team_join_requests (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  role_applied text not null,
  message text,
  status public.request_status not null default 'pending',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (team_id, requester_id)
);

create index if not exists idx_team_join_requests_team on public.team_join_requests(team_id, status);
create index if not exists idx_team_join_requests_requester on public.team_join_requests(requester_id);

drop trigger if exists trg_team_join_requests_updated_at on public.team_join_requests;
create trigger trg_team_join_requests_updated_at
  before update on public.team_join_requests
  for each row execute function public.set_updated_at();

-- 17. communities (WhatsApp invite links managed by admins; no group chat inside app)
create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null,
  college_id uuid references public.colleges(id) on delete set null,
  whatsapp_link text not null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_communities_college on public.communities(college_id, is_active);

drop trigger if exists trg_communities_updated_at on public.communities;
create trigger trg_communities_updated_at
  before update on public.communities
  for each row execute function public.set_updated_at();

-- 18. community_posts
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid references public.communities(id) on delete set null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  content text not null,
  post_type public.post_type not null default 'discussion',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_community_posts_created on public.community_posts(created_at desc);
create index if not exists idx_community_posts_community on public.community_posts(community_id);

drop trigger if exists trg_community_posts_updated_at on public.community_posts;
create trigger trg_community_posts_updated_at
  before update on public.community_posts
  for each row execute function public.set_updated_at();

-- 19. community_comments
create table if not exists public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_community_comments_post on public.community_comments(post_id, created_at asc);

drop trigger if exists trg_community_comments_updated_at on public.community_comments;
create trigger trg_community_comments_updated_at
  before update on public.community_comments
  for each row execute function public.set_updated_at();

-- 20. conversations (strictly 1-to-1 messaging only)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  participant_one_id uuid not null references public.profiles(id) on delete cascade,
  participant_two_id uuid not null references public.profiles(id) on delete cascade,
  last_message_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  check (participant_one_id <> participant_two_id)
);

create unique index if not exists idx_conversations_pair_unique
  on public.conversations (
    least(participant_one_id, participant_two_id),
    greatest(participant_one_id, participant_two_id)
  );

create index if not exists idx_conversations_last_message on public.conversations(last_message_at desc);

-- 21. messages
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0),
  is_read boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_messages_conversation_created on public.messages(conversation_id, created_at asc);

-- Update conversation last_message_at on new message
create or replace function public.bump_conversation_last_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set last_message_at = new.created_at
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists trg_messages_bump_conversation on public.messages;
create trigger trg_messages_bump_conversation
  after insert on public.messages
  for each row execute function public.bump_conversation_last_message();

-- 22. quizzes
create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  subject_id uuid references public.subjects(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  duration_minutes integer not null default 15 check (duration_minutes > 0),
  total_marks integer not null default 10 check (total_marks > 0),
  is_published boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_quizzes_subject_published on public.quizzes(subject_id, is_published);

-- 23. quiz_questions
create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  question_text text not null,
  options text[] not null check (array_length(options, 1) >= 2),
  correct_option_index integer not null check (correct_option_index >= 0),
  marks integer not null default 1 check (marks > 0),
  order_index integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_quiz_questions_quiz on public.quiz_questions(quiz_id, order_index asc);

-- 24. quiz_attempts
create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  score integer not null default 0,
  total_marks integer not null default 0,
  completed_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_quiz_attempts_user on public.quiz_attempts(user_id, completed_at desc);
create index if not exists idx_quiz_attempts_quiz on public.quiz_attempts(quiz_id, score desc);

-- 25. study_plans
create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  subject_id uuid references public.subjects(id) on delete set null,
  target_date date not null,
  status public.study_status not null default 'pending',
  priority public.study_priority not null default 'medium',
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_study_plans_user_date on public.study_plans(user_id, target_date asc);

drop trigger if exists trg_study_plans_updated_at on public.study_plans;
create trigger trg_study_plans_updated_at
  before update on public.study_plans
  for each row execute function public.set_updated_at();

-- 26. achievements
create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  issuer_or_event text not null,
  description text,
  achieved_on date,
  proof_url text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_achievements_user on public.achievements(user_id, achieved_on desc);

-- 27. certificates
create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  issuing_organization text not null,
  issued_on date,
  credential_id text,
  file_path text not null,
  file_url text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_certificates_user on public.certificates(user_id, issued_on desc);

-- 28. verification_requests
create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_role public.user_role not null check (requested_role in ('mentor', 'topper')),
  proof_file_path text not null,
  proof_file_url text not null,
  notes text,
  status public.verification_status not null default 'pending',
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_verification_requests_user on public.verification_requests(user_id, created_at desc);
create index if not exists idx_verification_requests_status on public.verification_requests(status, created_at asc);

-- 29. badges
create table if not exists public.badges (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text not null,
  criteria text not null,
  points_reward integer not null default 25,
  created_at timestamptz not null default timezone('utc', now())
);

-- 30. user_badges
create table if not exists public.user_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_id uuid not null references public.badges(id) on delete cascade,
  awarded_at timestamptz not null default timezone('utc', now()),
  unique (user_id, badge_id)
);

create index if not exists idx_user_badges_user on public.user_badges(user_id);

-- 31. resources
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  subject_id uuid references public.subjects(id) on delete set null,
  resource_type public.resource_type not null default 'cheatsheet',
  file_path text,
  file_url text,
  external_url text,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_resources_subject_type on public.resources(subject_id, resource_type);

-- 32. announcements
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  target_college_id uuid references public.colleges(id) on delete set null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  is_pinned boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_announcements_pinned_created on public.announcements(is_pinned desc, created_at desc);

-- 33. notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  link_path text,
  is_read boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notifications_user_read on public.notifications(user_id, is_read, created_at desc);

-- 34. reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null,
  target_id uuid not null,
  reason text not null,
  status public.report_status not null default 'open',
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_reports_status on public.reports(status, created_at desc);

-- 35. blocks
create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index if not exists idx_blocks_pair on public.blocks(blocker_id, blocked_id);

-- Automatic profile provisioning when a user signs up via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_username text;
  v_college_id uuid;
  v_branch_id uuid;
  v_semester_id uuid;
begin
  v_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1));
  v_username := lower(coalesce(nullif(trim(new.raw_user_meta_data ->> 'username'), ''), split_part(new.email, '@', 1) || '_' || substr(new.id::text, 1, 6)));

  begin
    v_college_id := nullif(new.raw_user_meta_data ->> 'college_id', '')::uuid;
  exception when others then
    v_college_id := null;
  end;

  begin
    v_branch_id := nullif(new.raw_user_meta_data ->> 'branch_id', '')::uuid;
  exception when others then
    v_branch_id := null;
  end;

  begin
    v_semester_id := nullif(new.raw_user_meta_data ->> 'semester_id', '')::uuid;
  exception when others then
    v_semester_id := null;
  end;

  insert into public.profiles (id, name, username, email, role, college_id, branch_id, semester_id)
  values (new.id, v_name, v_username, new.email, 'student', v_college_id, v_branch_id, v_semester_id)
  on conflict (id) do update
    set name = excluded.name,
        email = excluded.email,
        college_id = coalesce(excluded.college_id, public.profiles.college_id),
        branch_id = coalesce(excluded.branch_id, public.profiles.branch_id),
        semester_id = coalesce(excluded.semester_id, public.profiles.semester_id);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Enable Supabase Realtime for live 1-to-1 messaging, notifications, and feed
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.conversations;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.community_posts;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.community_comments;
exception when duplicate_object then null; end $$;
