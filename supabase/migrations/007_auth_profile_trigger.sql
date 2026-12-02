-- 007_auth_profile_trigger.sql
-- Ensure every Supabase Auth user gets a corresponding public.profiles row.
-- This is intentionally idempotent and safe to rerun.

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
    split_part(coalesce(new.email, ''), '@', 1),
    'Student'
  );

  v_base_username := lower(
    regexp_replace(
      coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
        split_part(coalesce(new.email, ''), '@', 1),
        'student'
      ),
      '[^a-z0-9_]+',
      '_',
      'g'
    )
  );

  if length(v_base_username) < 3 then
    v_base_username := 'user_' || substr(new.id::text, 1, 6);
  end if;

  v_base_username := left(v_base_username, 23);

  if exists (
    select 1
    from public.profiles
    where username = v_base_username
      and id <> new.id
  ) then
    v_username := left(v_base_username, 16) || '_' || substr(new.id::text, 1, 6);
  else
    v_username := v_base_username;
  end if;

  v_avatar_url := nullif(
    trim(coalesce(
      new.raw_user_meta_data ->> 'avatar_url',
      new.raw_user_meta_data ->> 'picture'
    )),
    ''
  );

  begin
    v_board_id := nullif(new.raw_user_meta_data ->> 'board_id', '')::uuid;
  exception when others then
    v_board_id := null;
  end;

  begin
    v_college_id := nullif(new.raw_user_meta_data ->> 'college_id', '')::uuid;
  exception when others then
    v_college_id := null;
  end;

  begin
    v_course_id := nullif(
      coalesce(
        new.raw_user_meta_data ->> 'course_id',
        new.raw_user_meta_data ->> 'branch_id'
      ),
      ''
    )::uuid;
  exception when others then
    v_course_id := null;
  end;

  v_branch_id := v_course_id;

  begin
    v_year_id := nullif(new.raw_user_meta_data ->> 'year_id', '')::uuid;
  exception when others then
    v_year_id := null;
  end;

  begin
    v_semester_id := nullif(new.raw_user_meta_data ->> 'semester_id', '')::uuid;
  exception when others then
    v_semester_id := null;
  end;

  insert into public.profiles (
    id,
    name,
    username,
    email,
    role,
    avatar_url,
    board_id,
    college_id,
    course_id,
    branch_id,
    year_id,
    semester_id
  )
  values (
    new.id,
    v_name,
    v_username,
    new.email,
    'student',
    v_avatar_url,
    v_board_id,
    v_college_id,
    v_course_id,
    v_branch_id,
    v_year_id,
    v_semester_id
  )
  on conflict (id) do update
  set
    name = excluded.name,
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

revoke all on function public.handle_new_user() from public;
grant execute on function public.handle_new_user() to postgres, service_role;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Backfill profiles for existing Auth users that do not have one.
-- Existing profile rows are never overwritten.
insert into public.profiles (
  id,
  name,
  username,
  email,
  role,
  avatar_url
)
select
  u.id,
  coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(u.email, ''), '@', 1),
    'Student'
  ),
  left(
    lower(
      regexp_replace(
        coalesce(
          nullif(trim(u.raw_user_meta_data ->> 'username'), ''),
          split_part(coalesce(u.email, ''), '@', 1),
          'student'
        ),
        '[^a-z0-9_]+',
        '_',
        'g'
      )
    ),
    30
  ),
  u.email,
  'student',
  nullif(trim(coalesce(
    u.raw_user_meta_data ->> 'avatar_url',
    u.raw_user_meta_data ->> 'picture'
  )), '')
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;
