-- 019_livekit_direct_calls.sql
-- Persist call invitations and call history; access is limited to the two conversation participants.

create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  callee_id uuid not null references public.profiles(id) on delete cascade,
  call_type text not null check (call_type in ('audio', 'video')),
  status text not null default 'ringing'
    check (status in ('ringing', 'active', 'ended', 'missed', 'rejected')),
  room_name text not null unique check (room_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  constraint call_sessions_distinct_participants check (caller_id <> callee_id)
);

create index if not exists call_sessions_conversation_created_idx
  on public.call_sessions (conversation_id, created_at desc);
create index if not exists call_sessions_callee_status_idx
  on public.call_sessions (callee_id, status, created_at desc);

-- Only one ringing or active call can exist per direct conversation.
create unique index if not exists call_sessions_one_live_call_per_conversation
  on public.call_sessions (conversation_id)
  where status in ('ringing', 'active');

create or replace function public.set_call_session_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if old.status = 'ringing' and new.status not in ('active', 'ended', 'missed', 'rejected') then
      raise exception 'Invalid call status transition';
    elsif old.status = 'active' and new.status <> 'ended' then
      raise exception 'An active call can only be ended';
    elsif old.status in ('ended', 'missed', 'rejected') then
      raise exception 'A completed call cannot be changed';
    end if;

    if new.status = 'active' then
      new.started_at := coalesce(old.started_at, now());
    elsif new.status in ('ended', 'missed', 'rejected') then
      new.ended_at := now();
    end if;
  end if;
  return new;
end;
$;

revoke all on function public.set_call_session_timestamps() from public, anon, authenticated;

drop trigger if exists call_sessions_timestamps on public.call_sessions;
create trigger call_sessions_timestamps
before update on public.call_sessions
for each row execute function public.set_call_session_timestamps();

alter table public.call_sessions enable row level security;
revoke all on public.call_sessions from anon, authenticated;
grant select on public.call_sessions to authenticated;
grant insert (conversation_id, caller_id, callee_id, call_type, room_name) on public.call_sessions to authenticated;
grant update (status) on public.call_sessions to authenticated;

drop policy if exists "Participants read their call history" on public.call_sessions;
create policy "Participants read their call history"
  on public.call_sessions for select to authenticated
  using (
    caller_id = public.current_profile_id()
    or callee_id = public.current_profile_id()
  );

drop policy if exists "Conversation callers create call invitations" on public.call_sessions;
create policy "Conversation callers create call invitations"
  on public.call_sessions for insert to authenticated
  with check (
    caller_id = public.current_profile_id()
    and callee_id <> public.current_profile_id()
    and status = 'ringing'
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (
          (c.participant_one_id = caller_id and c.participant_two_id = callee_id)
          or (c.participant_two_id = caller_id and c.participant_one_id = callee_id)
        )
        and not public.is_blocked_pair(c.participant_one_id, c.participant_two_id)
    )
  );

drop policy if exists "Callees respond to incoming calls" on public.call_sessions;
create policy "Callees respond to incoming calls"
  on public.call_sessions for update to authenticated
  using (callee_id = public.current_profile_id() and status = 'ringing')
  with check (
    callee_id = public.current_profile_id()
    and status in ('active', 'rejected', 'missed')
  );

drop policy if exists "Call participants cancel or end calls" on public.call_sessions;
create policy "Call participants cancel or end calls"
  on public.call_sessions for update to authenticated
  using (
    (caller_id = public.current_profile_id() and status in ('ringing', 'active'))
    or (callee_id = public.current_profile_id() and status = 'active')
  )
  with check (
    (caller_id = public.current_profile_id() and status in ('ended', 'missed'))
    or (callee_id = public.current_profile_id() and status = 'ended')
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'call_sessions'
  ) then
    alter publication supabase_realtime add table public.call_sessions;
  end if;
exception when undefined_object then
  raise notice 'supabase_realtime publication is not configured; call invitations will load on refresh';
end;
$$;
),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  constraint call_sessions_distinct_participants check (caller_id <> callee_id)
);

create index if not exists call_sessions_conversation_created_idx
  on public.call_sessions (conversation_id, created_at desc);
create index if not exists call_sessions_callee_status_idx
  on public.call_sessions (callee_id, status, created_at desc);

-- Only one ringing or active call can exist per direct conversation.
create unique index if not exists call_sessions_one_live_call_per_conversation
  on public.call_sessions (conversation_id)
  where status in ('ringing', 'active');

create or replace function public.set_call_session_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if old.status = 'ringing' and new.status not in ('active', 'ended', 'missed', 'rejected') then
      raise exception 'Invalid call status transition';
    elsif old.status = 'active' and new.status <> 'ended' then
      raise exception 'An active call can only be ended';
    elsif old.status in ('ended', 'missed', 'rejected') then
      raise exception 'A completed call cannot be changed';
    end if;

    if new.status = 'active' then
      new.started_at := coalesce(old.started_at, now());
    elsif new.status in ('ended', 'missed', 'rejected') then
      new.ended_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists call_sessions_timestamps on public.call_sessions;
create trigger call_sessions_timestamps
before update on public.call_sessions
for each row execute function public.set_call_session_timestamps();

alter table public.call_sessions enable row level security;
grant select, insert on public.call_sessions to authenticated;
grant update (status) on public.call_sessions to authenticated;

drop policy if exists "Participants read their call history" on public.call_sessions;
create policy "Participants read their call history"
  on public.call_sessions for select to authenticated
  using (
    caller_id = public.current_profile_id()
    or callee_id = public.current_profile_id()
  );

drop policy if exists "Conversation callers create call invitations" on public.call_sessions;
create policy "Conversation callers create call invitations"
  on public.call_sessions for insert to authenticated
  with check (
    caller_id = public.current_profile_id()
    and callee_id <> public.current_profile_id()
    and status = 'ringing'
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (
          (c.participant_one_id = caller_id and c.participant_two_id = callee_id)
          or (c.participant_two_id = caller_id and c.participant_one_id = callee_id)
        )
        and not public.is_blocked_pair(c.participant_one_id, c.participant_two_id)
    )
  );

drop policy if exists "Callees respond to incoming calls" on public.call_sessions;
create policy "Callees respond to incoming calls"
  on public.call_sessions for update to authenticated
  using (callee_id = public.current_profile_id() and status = 'ringing')
  with check (
    callee_id = public.current_profile_id()
    and status in ('active', 'rejected', 'missed')
  );

drop policy if exists "Call participants cancel or end calls" on public.call_sessions;
create policy "Call participants cancel or end calls"
  on public.call_sessions for update to authenticated
  using (
    (caller_id = public.current_profile_id() and status in ('ringing', 'active'))
    or (callee_id = public.current_profile_id() and status = 'active')
  )
  with check (
    (caller_id = public.current_profile_id() and status in ('ended', 'missed'))
    or (callee_id = public.current_profile_id() and status = 'ended')
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'call_sessions'
  ) then
    alter publication supabase_realtime add table public.call_sessions;
  end if;
exception when undefined_object then
  raise notice 'supabase_realtime publication is not configured; call invitations will load on refresh';
end;
$$;
