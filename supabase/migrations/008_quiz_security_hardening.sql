-- 008_quiz_security_hardening.sql
-- Keep answer keys and score calculation on the server.

-- Students may read quiz prompts and options, never the answer key.
create or replace view public.published_quiz_questions
with (security_barrier = true)
as
select
  qq.id,
  qq.quiz_id,
  qq.question_text,
  qq.options,
  qq.marks,
  qq.order_index,
  qq.created_at
from public.quiz_questions qq
join public.quizzes q on q.id = qq.quiz_id
where q.is_published = true
   or q.created_by = auth.uid()
   or public.is_admin();

revoke all on public.quiz_questions from public, anon, authenticated;
grant insert on public.quiz_questions to authenticated;
grant select on public.published_quiz_questions to authenticated;

-- Attempts are private. The UI only reads the current user's attempts.
drop policy if exists "Users view own quiz attempts and leaderboard scores" on public.quiz_attempts;
create policy "Users view own quiz attempts" on public.quiz_attempts
  for select to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- Never trust score or total_marks sent by the browser.
create or replace function public.grade_quiz_attempt()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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

  if jsonb_typeof(new.answers) <> 'object' then
    raise exception 'Quiz answers must be an object.';
  end if;

  if not exists (
    select 1 from public.quizzes
    where id = new.quiz_id and is_published = true
  ) then
    raise exception 'This quiz is not available.';
  end if;

  if exists (
    select 1
    from jsonb_each(new.answers) answer
    where not exists (
      select 1
      from public.quiz_questions qq
      where qq.id::text = answer.key
        and qq.quiz_id = new.quiz_id
    )
  ) then
    raise exception 'Answers contain a question outside this quiz.';
  end if;

  for v_question in
    select id, options, correct_option_index, marks
    from public.quiz_questions
    where quiz_id = new.quiz_id
  loop
    if v_question.correct_option_index >= cardinality(v_question.options) then
      raise exception 'A quiz question has an invalid answer key.';
    end if;

    v_total_marks := v_total_marks + v_question.marks;

    if new.answers ? v_question.id::text then
      v_answer_text := new.answers ->> v_question.id::text;

      if v_answer_text is null or v_answer_text !~ '^[0-9]+
        raise exception 'Each answer must be a valid option index.';
      end if;

      v_answer := v_answer_text::integer;
      if v_answer >= cardinality(v_question.options) then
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
$$;

drop trigger if exists trg_grade_quiz_attempt on public.quiz_attempts;
create trigger trg_grade_quiz_attempt
  before insert on public.quiz_attempts
  for each row execute function public.grade_quiz_attempt();

-- Award points atomically after the database has graded an attempt.
create or replace function public.protect_profile_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.points is distinct from old.points
     and current_setting('app.quiz_points_update', true) is distinct from 'on'
     and not public.is_admin() then
    raise exception 'Points can only be changed by a verified server-side award.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_profile_points on public.profiles;
create trigger trg_protect_profile_points
  before update on public.profiles
  for each row execute function public.protect_profile_points();

create or replace function public.award_quiz_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
$$;

drop trigger if exists trg_award_quiz_points on public.quiz_attempts;
create trigger trg_award_quiz_points
  after insert on public.quiz_attempts
  for each row execute function public.award_quiz_points();
 then
        raise exception 'Each answer must be a valid option index.';
      end if;

      v_answer := v_answer_text::integer;
      if v_answer >= cardinality(v_question.options) then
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
$$;

drop trigger if exists trg_grade_quiz_attempt on public.quiz_attempts;
create trigger trg_grade_quiz_attempt
  before insert on public.quiz_attempts
  for each row execute function public.grade_quiz_attempt();

-- Award points atomically after the database has graded an attempt.
create or replace function public.protect_profile_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.points is distinct from old.points
     and current_setting('app.quiz_points_update', true) is distinct from 'on'
     and not public.is_admin() then
    raise exception 'Points can only be changed by a verified server-side award.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_profile_points on public.profiles;
create trigger trg_protect_profile_points
  before update on public.profiles
  for each row execute function public.protect_profile_points();

create or replace function public.award_quiz_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
$$;

drop trigger if exists trg_award_quiz_points on public.quiz_attempts;
create trigger trg_award_quiz_points
  after insert on public.quiz_attempts
  for each row execute function public.award_quiz_points();
