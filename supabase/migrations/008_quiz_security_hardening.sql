-- 008_quiz_security_hardening.sql
-- Keep answer keys and score calculation on the server.

-- Verified educators are mentors/toppers approved by an admin.
create or replace function public.is_verified_educator_or_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and (
        role = 'admin'
        or (role in ('mentor', 'topper') and is_verified = true)
      )
  );
$function$;

revoke execute on function public.is_verified_educator_or_admin() from public, anon;
grant execute on function public.is_verified_educator_or_admin() to authenticated;

-- Require verified educator status for educator-only content actions.
drop policy if exists "Mentors toppers admins create sessions" on public.sessions;
create policy "Verified educators and admins create sessions" on public.sessions
  for insert to authenticated
  with check (auth.uid() = host_id and public.is_verified_educator_or_admin());

drop policy if exists "Hosts or admins delete sessions" on public.sessions;
create policy "Verified hosts or admins delete sessions" on public.sessions
  for delete to authenticated
  using (public.is_admin() or (auth.uid() = host_id and public.is_verified_educator_or_admin()));

drop policy if exists "Hosts or admins update sessions" on public.sessions;
create policy "Verified hosts or admins update sessions" on public.sessions
  for update to authenticated
  using (public.is_admin() or (auth.uid() = host_id and public.is_verified_educator_or_admin()))
  with check (public.is_admin() or (auth.uid() = host_id and public.is_verified_educator_or_admin()));

drop policy if exists "Mentors toppers admins create quizzes" on public.quizzes;
create policy "Verified educators and admins create quizzes" on public.quizzes
  for insert to authenticated
  with check (auth.uid() = created_by and public.is_verified_educator_or_admin());

drop policy if exists "Creators or admins update quizzes" on public.quizzes;
create policy "Verified creators or admins update quizzes" on public.quizzes
  for update to authenticated
  using (public.is_admin() or (auth.uid() = created_by and public.is_verified_educator_or_admin()))
  with check (public.is_admin() or (auth.uid() = created_by and public.is_verified_educator_or_admin()));

drop policy if exists "Creators or admins delete quizzes" on public.quizzes;
create policy "Verified creators or admins delete quizzes" on public.quizzes
  for delete to authenticated
  using (public.is_admin() or (auth.uid() = created_by and public.is_verified_educator_or_admin()));

drop policy if exists "Quiz creators manage questions" on public.quiz_questions;
create policy "Verified quiz creators manage questions" on public.quiz_questions
  for all to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and q.created_by = auth.uid()
        and public.is_verified_educator_or_admin()
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and q.created_by = auth.uid()
        and public.is_verified_educator_or_admin()
    )
  );

drop policy if exists "Quiz questions readable by authenticated" on public.quiz_questions;
drop policy if exists "Quiz creators manage questions" on public.quiz_questions;
create policy "Published quiz questions readable by authenticated" on public.quiz_questions
  for select to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and (q.is_published = true or q.created_by = auth.uid() or public.is_admin())
    )
  );

revoke all on public.quiz_questions from public, anon, authenticated;
grant select (
  id, quiz_id, question_text, options, marks, order_index, created_at
) on public.quiz_questions to authenticated;
grant insert on public.quiz_questions to authenticated;

drop policy if exists "Users view own quiz attempts and leaderboard scores" on public.quiz_attempts;
drop policy if exists "Users view own quiz attempts" on public.quiz_attempts;
create policy "Users view own quiz attempts" on public.quiz_attempts
  for select to authenticated
  using (auth.uid() = user_id or public.is_admin());

create or replace function public.validate_quiz_question_answer_key()
returns trigger
language plpgsql
set search_path = public
as $validate$
begin
  if new.correct_option_index < 0
     or new.correct_option_index >= cardinality(new.options) then
    raise exception 'Correct option must match one of the available options.';
  end if;
  return new;
end;
$validate$;

drop trigger if exists trg_validate_quiz_question_answer_key on public.quiz_questions;
create trigger trg_validate_quiz_question_answer_key
  before insert or update of options, correct_option_index on public.quiz_questions
  for each row execute function public.validate_quiz_question_answer_key();

create or replace function public.grade_quiz_attempt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $grade$
declare
  v_question record;
  v_answer_text text;
  v_answer integer;
  v_score integer := 0;
  v_total_marks integer := 0;
begin
  if auth.uid() is null or auth.uid() <> new.user_id then
    raise exception 'You can only submit your own quiz attempt.';
  end if;

  if jsonb_typeof(new.answers) is distinct from 'object' then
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
    where id = new.quiz_id and created_by = auth.uid()
  ) then
    raise exception 'You cannot earn points by attempting your own quiz.';
  end if;

  if exists (
    select 1
    from jsonb_each(new.answers) answer
    where not exists (
      select 1 from public.quiz_questions qq
      where qq.id::text = answer.key and qq.quiz_id = new.quiz_id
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
       or v_question.correct_option_index >= cardinality(v_question.options) then
      raise exception 'A quiz question has an invalid answer key.';
    end if;

    v_total_marks := v_total_marks + v_question.marks;

    if new.answers ? v_question.id::text then
      v_answer_text := new.answers ->> v_question.id::text;
      if v_answer_text is null or v_answer_text = '' or v_answer_text ~ '[^0-9]' then
        raise exception 'Each answer must be a valid option index.';
      end if;

      v_answer := v_answer_text::integer;
      if v_answer < 0 or v_answer >= cardinality(v_question.options) then
        raise exception 'An answer is outside the available options.';
      end if;

      if v_answer = v_question.correct_option_index then
        v_score := v_score + v_question.marks;
      end if;
    end if;
  end loop;

  new.score := v_score;
  new.total_marks := v_total_marks;
  new.completed_at := timezone('utc', now());
  return new;
end;
$grade$;

drop trigger if exists trg_grade_quiz_attempt on public.quiz_attempts;
create trigger trg_grade_quiz_attempt
  before insert on public.quiz_attempts
  for each row execute function public.grade_quiz_attempt();

create or replace function public.protect_profile_points()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $protect$
begin
  if new.points is distinct from old.points
     and current_setting('app.quiz_points_update', true) is distinct from 'on'
     and not public.is_admin() then
    raise exception 'Points can only be changed by a verified server-side award.';
  end if;
  return new;
end;
$protect$;

drop trigger if exists trg_protect_profile_points on public.profiles;
create trigger trg_protect_profile_points
  before update on public.profiles
  for each row execute function public.protect_profile_points();

create or replace function public.award_quiz_points()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $award$
begin
  if new.score > 0 then
    perform set_config('app.quiz_points_update', 'on', true);
    update public.profiles
    set points = points + new.score
    where id = new.user_id;
    perform set_config('app.quiz_points_update', 'off', true);
  end if;
  return new;
end;
$award$;

drop trigger if exists trg_award_quiz_points on public.quiz_attempts;
create trigger trg_award_quiz_points
  after insert on public.quiz_attempts
  for each row execute function public.award_quiz_points();

-- These functions are trigger-only. Do not expose them as RPC endpoints.
revoke execute on function public.grade_quiz_attempt() from public, anon, authenticated;
revoke execute on function public.validate_quiz_question_answer_key() from public, anon, authenticated;
revoke execute on function public.protect_profile_points() from public, anon, authenticated;
revoke execute on function public.award_quiz_points() from public, anon, authenticated;
