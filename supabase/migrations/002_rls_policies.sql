-- 002_rls_policies.sql
-- Row Level Security policies for Backbench

-- Security helper functions (avoids RLS recursion on profiles)
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_mentor_or_higher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role in ('mentor', 'topper', 'admin')
  );
$$;

create or replace function public.is_blocked_pair(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = user_a and blocked_id = user_b)
       or (blocker_id = user_b and blocked_id = user_a)
  );
$$;

-- Enable RLS across all tables
alter table public.colleges enable row level security;
alter table public.branches enable row level security;
alter table public.semesters enable row level security;
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.notes enable row level security;
alter table public.sessions enable row level security;
alter table public.question_papers enable row level security;
alter table public.unit_papers enable row level security;
alter table public.repeated_questions enable row level security;
alter table public.important_questions enable row level security;
alter table public.internships enable row level security;
alter table public.hackathons enable row level security;
alter table public.projects enable row level security;
alter table public.teams enable row level security;
alter table public.team_join_requests enable row level security;
alter table public.communities enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.study_plans enable row level security;
alter table public.achievements enable row level security;
alter table public.certificates enable row level security;
alter table public.verification_requests enable row level security;
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;
alter table public.resources enable row level security;
alter table public.announcements enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;

-- Retry-safe migration repair: remove policies from public tables before recreating
-- the definitions below. Later migrations deliberately replace relevant policies.
do $migration$
declare
  v_policy record;
begin
  for v_policy in
    select schemaname, tablename, policyname
    from pg_catalog.pg_policies
    where schemaname = 'public'
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      v_policy.policyname,
      v_policy.schemaname,
      v_policy.tablename
    );
  end loop;
end;
$migration$;

-- Reference tables (colleges, branches, semesters, subjects, badges): public read, admin write
create policy "Reference colleges readable by all" on public.colleges for select using (true);
create policy "Admins manage colleges" on public.colleges for all using (public.is_admin()) with check (public.is_admin());

create policy "Reference branches readable by all" on public.branches for select using (true);
create policy "Admins manage branches" on public.branches for all using (public.is_admin()) with check (public.is_admin());

create policy "Reference semesters readable by all" on public.semesters for select using (true);
create policy "Admins manage semesters" on public.semesters for all using (public.is_admin()) with check (public.is_admin());

create policy "Subjects readable by authenticated" on public.subjects for select to authenticated using (true);
create policy "Admins manage subjects" on public.subjects for all using (public.is_admin()) with check (public.is_admin());

create policy "Badges readable by authenticated" on public.badges for select to authenticated using (true);
create policy "Admins manage badges" on public.badges for all using (public.is_admin()) with check (public.is_admin());

-- Profiles
create policy "Profiles readable by authenticated" on public.profiles
  for select to authenticated using (true);

create policy "Users insert own profile" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

create policy "Users update own profile without escalating role" on public.profiles
  for update to authenticated
  using (auth.uid() = id or public.is_admin())
  with check (
    public.is_admin()
    or (
      auth.uid() = id
      and role = (select p.role from public.profiles p where p.id = auth.uid())
      and is_verified = (select p.is_verified from public.profiles p where p.id = auth.uid())
    )
  );

-- Learning tables: notes, question_papers, unit_papers, repeated_questions, important_questions, resources, sessions
create policy "Notes readable by authenticated" on public.notes for select to authenticated using (true);
create policy "Users upload own notes" on public.notes for insert to authenticated with check (auth.uid() = author_id);
create policy "Owners or admins update notes" on public.notes for update to authenticated using (auth.uid() = author_id or public.is_admin());
create policy "Owners or admins delete notes" on public.notes for delete to authenticated using (auth.uid() = author_id or public.is_admin());

create policy "Question papers readable by authenticated" on public.question_papers for select to authenticated using (true);
create policy "Users upload question papers" on public.question_papers for insert to authenticated with check (auth.uid() = uploaded_by);
create policy "Owners or admins delete question papers" on public.question_papers for delete to authenticated using (auth.uid() = uploaded_by or public.is_admin());

create policy "Unit papers readable by authenticated" on public.unit_papers for select to authenticated using (true);
create policy "Users upload unit papers" on public.unit_papers for insert to authenticated with check (auth.uid() = uploaded_by);
create policy "Owners or admins delete unit papers" on public.unit_papers for delete to authenticated using (auth.uid() = uploaded_by or public.is_admin());

create policy "Repeated questions readable by authenticated" on public.repeated_questions for select to authenticated using (true);
create policy "Users add repeated questions" on public.repeated_questions for insert to authenticated with check (auth.uid() = added_by);
create policy "Owners or admins update repeated questions" on public.repeated_questions for update to authenticated using (auth.uid() = added_by or public.is_admin());
create policy "Owners or admins delete repeated questions" on public.repeated_questions for delete to authenticated using (auth.uid() = added_by or public.is_admin());

create policy "Important questions readable by authenticated" on public.important_questions for select to authenticated using (true);
create policy "Users add important questions" on public.important_questions for insert to authenticated with check (auth.uid() = added_by);
create policy "Owners or admins update important questions" on public.important_questions for update to authenticated using (auth.uid() = added_by or public.is_admin());
create policy "Owners or admins delete important questions" on public.important_questions for delete to authenticated using (auth.uid() = added_by or public.is_admin());

create policy "Resources readable by authenticated" on public.resources for select to authenticated using (true);
create policy "Users add resources" on public.resources for insert to authenticated with check (auth.uid() = uploaded_by);
create policy "Owners or admins delete resources" on public.resources for delete to authenticated using (auth.uid() = uploaded_by or public.is_admin());

create policy "Sessions readable by authenticated" on public.sessions for select to authenticated using (true);
create policy "Mentors toppers admins create sessions" on public.sessions for insert to authenticated with check (auth.uid() = host_id and public.is_mentor_or_higher());
create policy "Hosts or admins update sessions" on public.sessions for update to authenticated using (auth.uid() = host_id or public.is_admin());
create policy "Hosts or admins delete sessions" on public.sessions for delete to authenticated using (auth.uid() = host_id or public.is_admin());

-- Opportunities
create policy "Internships readable by authenticated" on public.internships for select to authenticated using (true);
create policy "Authenticated users post internships" on public.internships for insert to authenticated with check (auth.uid() = posted_by);
create policy "Owners or admins update internships" on public.internships for update to authenticated using (auth.uid() = posted_by or public.is_admin());
create policy "Owners or admins delete internships" on public.internships for delete to authenticated using (auth.uid() = posted_by or public.is_admin());

create policy "Hackathons readable by authenticated" on public.hackathons for select to authenticated using (true);
create policy "Authenticated users post hackathons" on public.hackathons for insert to authenticated with check (auth.uid() = posted_by);
create policy "Owners or admins update hackathons" on public.hackathons for update to authenticated using (auth.uid() = posted_by or public.is_admin());
create policy "Owners or admins delete hackathons" on public.hackathons for delete to authenticated using (auth.uid() = posted_by or public.is_admin());

-- Build: projects, teams, team_join_requests
create policy "Projects readable by authenticated" on public.projects for select to authenticated using (true);
create policy "Users create own projects" on public.projects for insert to authenticated with check (auth.uid() = owner_id);
create policy "Owners or admins update projects" on public.projects for update to authenticated using (auth.uid() = owner_id or public.is_admin());
create policy "Owners or admins delete projects" on public.projects for delete to authenticated using (auth.uid() = owner_id or public.is_admin());

create policy "Teams readable by authenticated" on public.teams for select to authenticated using (true);
create policy "Users create teams" on public.teams for insert to authenticated with check (auth.uid() = lead_id);
create policy "Leads or admins update teams" on public.teams for update to authenticated using (auth.uid() = lead_id or public.is_admin());
create policy "Leads or admins delete teams" on public.teams for delete to authenticated using (auth.uid() = lead_id or public.is_admin());

create policy "Requesters and team leads view join requests" on public.team_join_requests
  for select to authenticated
  using (
    auth.uid() = requester_id
    or exists (select 1 from public.teams t where t.id = team_id and t.lead_id = auth.uid())
    or public.is_admin()
  );

create policy "Users submit join requests" on public.team_join_requests
  for insert to authenticated
  with check (auth.uid() = requester_id);

create policy "Team leads update join request status" on public.team_join_requests
  for update to authenticated
  using (
    exists (select 1 from public.teams t where t.id = team_id and t.lead_id = auth.uid())
    or public.is_admin()
  );

create policy "Requesters withdraw own join requests" on public.team_join_requests
  for delete to authenticated
  using (auth.uid() = requester_id or public.is_admin());

-- Communities (WhatsApp links managed by admins only)
create policy "Communities readable by authenticated" on public.communities for select to authenticated using (true);
create policy "Only admins create communities" on public.communities for insert to authenticated with check (public.is_admin() and auth.uid() = created_by);
create policy "Only admins update communities" on public.communities for update to authenticated using (public.is_admin());
create policy "Only admins delete communities" on public.communities for delete to authenticated using (public.is_admin());

create policy "Community posts readable by authenticated" on public.community_posts for select to authenticated using (true);
create policy "Users create posts" on public.community_posts for insert to authenticated with check (auth.uid() = author_id);
create policy "Authors or admins update posts" on public.community_posts for update to authenticated using (auth.uid() = author_id or public.is_admin());
create policy "Authors or admins delete posts" on public.community_posts for delete to authenticated using (auth.uid() = author_id or public.is_admin());

create policy "Community comments readable by authenticated" on public.community_comments for select to authenticated using (true);
create policy "Users create comments" on public.community_comments for insert to authenticated with check (auth.uid() = author_id);
create policy "Authors or admins update comments" on public.community_comments for update to authenticated using (auth.uid() = author_id or public.is_admin());
create policy "Authors or admins delete comments" on public.community_comments for delete to authenticated using (auth.uid() = author_id or public.is_admin());

-- Native 1-to-1 Messaging (conversations & messages)
create policy "Participants view own conversations" on public.conversations
  for select to authenticated
  using (auth.uid() = participant_one_id or auth.uid() = participant_two_id);

create policy "Users create 1-to-1 conversation if not blocked" on public.conversations
  for insert to authenticated
  with check (
    (auth.uid() = participant_one_id or auth.uid() = participant_two_id)
    and not public.is_blocked_pair(participant_one_id, participant_two_id)
  );

create policy "Participants view conversation messages" on public.messages
  for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.participant_one_id = auth.uid() or c.participant_two_id = auth.uid())
    )
  );

create policy "Participants send messages if not blocked" on public.messages
  for insert to authenticated
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.participant_one_id = auth.uid() or c.participant_two_id = auth.uid())
        and not public.is_blocked_pair(c.participant_one_id, c.participant_two_id)
    )
  );

create policy "Recipients mark messages read" on public.messages
  for update to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.participant_one_id = auth.uid() or c.participant_two_id = auth.uid())
    )
  );

-- Practice: quizzes, quiz_questions, quiz_attempts, study_plans
create policy "Published quizzes readable by authenticated" on public.quizzes
  for select to authenticated using (is_published or auth.uid() = created_by or public.is_admin());
create policy "Mentors toppers admins create quizzes" on public.quizzes
  for insert to authenticated with check (auth.uid() = created_by and public.is_mentor_or_higher());
create policy "Creators or admins update quizzes" on public.quizzes
  for update to authenticated using (auth.uid() = created_by or public.is_admin());
create policy "Creators or admins delete quizzes" on public.quizzes
  for delete to authenticated using (auth.uid() = created_by or public.is_admin());

create policy "Quiz questions readable by authenticated" on public.quiz_questions
  for select to authenticated using (true);
create policy "Quiz creators manage questions" on public.quiz_questions
  for all to authenticated
  using (
    exists (select 1 from public.quizzes q where q.id = quiz_id and (q.created_by = auth.uid() or public.is_admin()))
  )
  with check (
    exists (select 1 from public.quizzes q where q.id = quiz_id and (q.created_by = auth.uid() or public.is_admin()))
  );

create policy "Users view own quiz attempts and leaderboard scores" on public.quiz_attempts
  for select to authenticated using (true);
create policy "Users record own quiz attempts" on public.quiz_attempts
  for insert to authenticated with check (auth.uid() = user_id);

create policy "Users manage own study plans" on public.study_plans
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Profile: achievements, certificates, verification_requests, user_badges
create policy "Achievements readable by authenticated" on public.achievements for select to authenticated using (true);
create policy "Users manage own achievements" on public.achievements for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update own achievements" on public.achievements for update to authenticated using (auth.uid() = user_id);
create policy "Users delete own achievements" on public.achievements for delete to authenticated using (auth.uid() = user_id);

create policy "Certificates readable by authenticated" on public.certificates for select to authenticated using (true);
create policy "Users manage own certificates" on public.certificates for insert to authenticated with check (auth.uid() = user_id);
create policy "Users delete own certificates" on public.certificates for delete to authenticated using (auth.uid() = user_id);

create policy "Users view own verification requests and admins view all" on public.verification_requests
  for select to authenticated using (auth.uid() = user_id or public.is_admin());
create policy "Users submit own verification requests" on public.verification_requests
  for insert to authenticated with check (auth.uid() = user_id and status = 'pending');
create policy "Only admins review verification requests" on public.verification_requests
  for update to authenticated using (public.is_admin());

create policy "User badges readable by authenticated" on public.user_badges for select to authenticated using (true);
create policy "Admins award badges" on public.user_badges for insert to authenticated with check (public.is_admin());

-- Announcements, Notifications, Reports, Blocks
create policy "Announcements readable by authenticated" on public.announcements for select to authenticated using (true);
create policy "Only admins create announcements" on public.announcements for insert to authenticated with check (public.is_admin() and auth.uid() = author_id);
create policy "Only admins manage announcements" on public.announcements for update to authenticated using (public.is_admin());
create policy "Only admins delete announcements" on public.announcements for delete to authenticated using (public.is_admin());

create policy "Users view own notifications" on public.notifications
  for select to authenticated using (auth.uid() = user_id);
create policy "Users update own notifications" on public.notifications
  for update to authenticated using (auth.uid() = user_id);
create policy "Admins or system create notifications" on public.notifications
  for insert to authenticated with check (public.is_admin() or auth.uid() = user_id);

create policy "Users submit reports and admins view all" on public.reports
  for select to authenticated using (auth.uid() = reporter_id or public.is_admin());
create policy "Authenticated users create reports" on public.reports
  for insert to authenticated with check (auth.uid() = reporter_id);
create policy "Only admins update reports" on public.reports
  for update to authenticated using (public.is_admin());

create policy "Users manage own blocks" on public.blocks
  for all to authenticated
  using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id);
