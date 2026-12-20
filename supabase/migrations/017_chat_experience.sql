-- 017_chat_experience.sql
-- Add secure image sharing and persistent emoji reactions to direct messages.

alter table public.messages
  add column if not exists message_type text not null default 'text',
  add column if not exists attachment_path text,
  add column if not exists attachment_mime_type text,
  add column if not exists attachment_name text,
  add column if not exists attachment_size bigint;

alter table public.messages
  drop constraint if exists messages_message_type_check;

alter table public.messages
  add constraint messages_message_type_check
  check (message_type in ('text', 'image'));

alter table public.messages
  drop constraint if exists messages_attachment_size_check;

alter table public.messages
  add constraint messages_attachment_size_check
  check (attachment_size is null or attachment_size between 1 and 8388608);

-- Read receipts must never grant permission to edit message content or metadata.
drop policy if exists "Recipients mark messages read" on public.messages;
create policy "Recipients mark messages read"
  on public.messages for update to authenticated
  using (
    exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (
          (c.participant_one_id = public.current_profile_id() and sender_id = c.participant_two_id)
          or (c.participant_two_id = public.current_profile_id() and sender_id = c.participant_one_id)
        )
    )
  )
  with check (
    is_read = true
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (
          (c.participant_one_id = public.current_profile_id() and sender_id = c.participant_two_id)
          or (c.participant_two_id = public.current_profile_id() and sender_id = c.participant_one_id)
        )
    )
  );

revoke update on public.messages from authenticated;
grant update (is_read) on public.messages to authenticated;

create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  constraint message_reactions_one_per_user unique (message_id, user_id, emoji)
);

create index if not exists message_reactions_message_id_idx
  on public.message_reactions(message_id);

alter table public.message_reactions enable row level security;
grant select, insert, delete on public.message_reactions to authenticated;

drop policy if exists "Conversation participants read reactions" on public.message_reactions;
create policy "Conversation participants read reactions"
  on public.message_reactions for select to authenticated
  using (
    exists (
      select 1
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
      where m.id = message_id
        and (c.participant_one_id = public.current_profile_id() or c.participant_two_id = public.current_profile_id())
    )
  );

drop policy if exists "Participants add own reactions" on public.message_reactions;
create policy "Participants add own reactions"
  on public.message_reactions for insert to authenticated
  with check (
    public.current_profile_id() = user_id
    and exists (
      select 1
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
      where m.id = message_id
        and (c.participant_one_id = public.current_profile_id() or c.participant_two_id = public.current_profile_id())
        and not public.is_blocked_pair(c.participant_one_id, c.participant_two_id)
    )
  );

drop policy if exists "Users remove own reactions" on public.message_reactions;
create policy "Users remove own reactions"
  on public.message_reactions for delete to authenticated
  using (public.current_profile_id() = user_id);

-- Private bucket: each object is stored as <conversation-id>/<uploader-id>/<random-file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-media', 'chat-media', false, 8388608, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
set public = false,
    file_size_limit = 8388608,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Conversation members upload chat media" on storage.objects;
create policy "Conversation members upload chat media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = public.current_profile_id()::text
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (c.participant_one_id = public.current_profile_id() or c.participant_two_id = public.current_profile_id())
        and not public.is_blocked_pair(c.participant_one_id, c.participant_two_id)
    )
  );

drop policy if exists "Conversation members read chat media" on storage.objects;
create policy "Conversation members read chat media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-media'
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (c.participant_one_id = public.current_profile_id() or c.participant_two_id = public.current_profile_id())
    )
  );

drop policy if exists "Uploaders delete own chat media" on storage.objects;
create policy "Uploaders delete own chat media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = public.current_profile_id()::text
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (c.participant_one_id = public.current_profile_id() or c.participant_two_id = public.current_profile_id())
    )
  );

-- Realtime is optional for correctness (clients can reload reactions); add publication
-- membership only when it is not already present.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'message_reactions'
  ) then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
exception when undefined_object then
  raise notice 'supabase_realtime publication is not configured; reactions will load on refresh';
end;
$$;
