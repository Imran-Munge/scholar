create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role postgres superuser login;
create schema auth;
create schema storage;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create extension if not exists pgcrypto;
create publication supabase_realtime;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default jsonb_build_object(),
  created_at timestamptz not null default now()
);

create function auth.jwt()
returns jsonb
language sql
stable
as $function$
  select coalesce(
    current_setting('request.jwt.claims', true)::jsonb,
    jsonb_build_object()
  );
$function$;

create function auth.uid()
returns uuid
language sql
stable
as $function$
  select (auth.jwt() ->> 'sub')::uuid;
$function$;

create function auth.role()
returns text
language sql
stable
as $function$
  select auth.jwt() ->> 'role';
$function$;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null,
  name text not null,
  owner_id uuid,
  metadata jsonb not null default jsonb_build_object(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(bucket_id, name)
);

create function storage.foldername(text)
returns text[]
language sql
immutable
as $function$
  select string_to_array($1, chr(47));
$function$;

create table public.local_test_state (
  expected integer not null default 0,
  completed integer not null default 0
);
insert into public.local_test_state default values;

create function public.local_test_record(p_passed boolean, p_description text)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update public.local_test_state set completed = completed + 1;
  if not p_passed then
    raise exception 'Test failed: %', p_description;
  end if;
  return 'ok - ' || p_description;
end;
$function$;

create function public.plan(p_expected integer)
returns text
language plpgsql
as $function$
begin
  update public.local_test_state set expected = p_expected, completed = 0;
  return '1..' || p_expected;
end;
$function$;

create function public.ok(p_actual boolean, p_description text)
returns text
language sql
as $function$
  select public.local_test_record(coalesce(p_actual, false), p_description);
$function$;

create function public.is(p_actual anyelement, p_expected anyelement, p_description text)
returns text
language plpgsql
as $function$
begin
  return public.local_test_record(p_actual is not distinct from p_expected, p_description);
end;
$function$;

create function public.throws_ok(p_statement text, p_state text, p_message text, p_description text)
returns text
language plpgsql
as $function$
declare
  v_state text;
begin
  begin
    execute p_statement;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    return public.local_test_record(v_state = p_state, p_description);
  end;
  return public.local_test_record(false, p_description || ' (no exception raised)');
end;
$function$;

create function public.lives_ok(p_statement text, p_description text)
returns text
language plpgsql
as $function$
begin
  execute p_statement;
  return public.local_test_record(true, p_description);
exception when others then
  return public.local_test_record(false, p_description);
end;
$function$;

create function public.finish()
returns setof text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_expected integer;
  v_completed integer;
begin
  select expected, completed into v_expected, v_completed from public.local_test_state;
  if v_expected <> v_completed then
    raise exception 'Planned % tests but executed %.', v_expected, v_completed;
  end if;
  return next '1..' || v_expected;
end;
$function$;
