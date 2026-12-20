-- Per-user message deletion ("Delete for me") without changing the peer's history.
create table if not exists public.message_hides (
  message_id uuid not null references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists message_hides_user_conversation_idx
  on public.message_hides(user_id, conversation_id);

alter table public.message_hides enable row level security;
revoke all on public.message_hides from anon, authenticated;
grant select, insert on public.message_hides to authenticated;

drop policy if exists "Users read own hidden messages" on public.message_hides;
create policy "Users read own hidden messages"
  on public.message_hides for select to authenticated
  using (user_id = (select public.current_profile_id()));

drop policy if exists "Users hide own messages" on public.message_hides;
create policy "Users hide own messages"
  on public.message_hides for insert to authenticated
  with check (
    user_id = (select public.current_profile_id())
    and exists (
      select 1
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
      where m.id = message_hides.message_id
        and m.conversation_id = message_hides.conversation_id
        and (c.participant_one_id = (select public.current_profile_id())
          or c.participant_two_id = (select public.current_profile_id()))
    )
  );

-- Realtime requires SELECT grants and a matching RLS policy for INSERT delivery.
do $publication$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_catalog.pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'message_hides'
     ) then
    alter publication supabase_realtime add table public.message_hides;
  end if;
end;
$publication$;
