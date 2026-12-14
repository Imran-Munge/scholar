-- Limit security-definer helpers to authenticated policy checks and prevent
-- callers from probing data unrelated to their own account.

create or replace function public.is_blocked_pair(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null
    and auth.uid() in (user_a, user_b)
    and exists (
      select 1
      from public.blocks
      where (blocker_id = user_a and blocked_id = user_b)
         or (blocker_id = user_b and blocked_id = user_a)
    );
$function$;

revoke all on function public.is_blocked_pair(uuid, uuid) from public, anon;
grant execute on function public.is_blocked_pair(uuid, uuid) to authenticated;

create or replace function public.note_moderation_flags_unchanged(
  p_note_id uuid,
  p_verified boolean,
  p_recommended boolean
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.notes
    where id = p_note_id
      and is_verified = p_verified
      and is_topper_recommended = p_recommended
  );
$function$;

revoke all on function public.note_moderation_flags_unchanged(uuid, boolean, boolean)
  from public, anon;
grant execute on function public.note_moderation_flags_unchanged(uuid, boolean, boolean)
  to authenticated;

create index if not exists idx_quiz_attempts_quiz_user
  on public.quiz_attempts(quiz_id, user_id);

create or replace function public.award_quiz_points()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $award$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.quiz_id::text || ':' || new.user_id::text, 0)
  );

  if new.score > 0 and not exists (
    select 1
    from public.quiz_attempts
    where quiz_id = new.quiz_id
      and user_id = new.user_id
      and id <> new.id
      and score > 0
  ) then
    perform pg_catalog.set_config('app.quiz_points_update', 'on', true);
    update public.profiles
    set points = points + new.score
    where id = new.user_id;
    perform pg_catalog.set_config('app.quiz_points_update', 'off', true);
  end if;

  return new;
end;
$award$;
