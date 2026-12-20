-- WhatsApp-style chat actions: per-user chat hiding, message tombstones, replies and forwards.
-- Additive only: existing messages and conversations remain intact.

create table if not exists public.conversation_hides (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

alter table public.conversation_hides enable row level security;
revoke all on public.conversation_hides from anon, authenticated;
grant select, insert, delete on public.conversation_hides to authenticated;

drop policy if exists "Users read own hidden conversations" on public.conversation_hides;
create policy "Users read own hidden conversations"
  on public.conversation_hides for select to authenticated
  using (user_id = (select public.current_profile_id()));

drop policy if exists "Users hide own conversations" on public.conversation_hides;
create policy "Users hide own conversations"
  on public.conversation_hides for insert to authenticated
  with check (
    user_id = (select public.current_profile_id())
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.participant_one_id = (select public.current_profile_id())
          or c.participant_two_id = (select public.current_profile_id()))
    )
  );

drop policy if exists "Users unhide own conversations" on public.conversation_hides;
create policy "Users unhide own conversations"
  on public.conversation_hides for delete to authenticated
  using (user_id = (select public.current_profile_id()));

-- A new message brings a locally hidden conversation back into both inboxes.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.unhide_conversation_after_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  delete from public.conversation_hides
  where conversation_id = new.conversation_id;
  return new;
end;
$function$;

revoke all on function private.unhide_conversation_after_message() from public, anon, authenticated;
drop trigger if exists trg_unhide_conversation_after_message on public.messages;
create trigger trg_unhide_conversation_after_message
  after insert on public.messages
  for each row execute function private.unhide_conversation_after_message();

alter table public.messages
  add column if not exists is_deleted boolean not null default false,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid,
  add column if not exists reply_to_message_id uuid references public.messages(id) on delete set null,
  add column if not exists forwarded_from_message_id uuid references public.messages(id) on delete set null;

create index if not exists messages_reply_to_message_id_idx
  on public.messages(reply_to_message_id) where reply_to_message_id is not null;
create index if not exists messages_forwarded_from_message_id_idx
  on public.messages(forwarded_from_message_id) where forwarded_from_message_id is not null;

alter table public.messages
  drop constraint if exists messages_deleted_state_check;
alter table public.messages
  add constraint messages_deleted_state_check
  check (
    (is_deleted = false and deleted_at is null and deleted_by is null)
    or
    (is_deleted = true and deleted_at is not null and deleted_by is not null
      and content = '' and message_type = 'text'
      and attachment_path is null and attachment_mime_type is null
      and attachment_name is null and attachment_size is null
      and attachment_url is null and attachment_provider is null
      and attachment_slug is null)
  );

drop policy if exists "Participants send messages if not blocked" on public.messages;
create policy "Participants send messages if not blocked"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select public.current_profile_id())
    and is_deleted = false and deleted_at is null and deleted_by is null
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.participant_one_id = (select public.current_profile_id())
          or c.participant_two_id = (select public.current_profile_id()))
        and not public.is_blocked_pair(c.participant_one_id, c.participant_two_id)
    )
    and (
      reply_to_message_id is null
      or exists (
        select 1 from public.messages replied
        where replied.id = reply_to_message_id
          and replied.conversation_id = conversation_id
          and replied.is_deleted = false
      )
    )
    and (
      forwarded_from_message_id is null
      or exists (
        select 1 from public.messages forwarded
        join public.conversations source_conversation on source_conversation.id = forwarded.conversation_id
        where forwarded.id = forwarded_from_message_id
          and forwarded.is_deleted = false
          and (source_conversation.participant_one_id = (select public.current_profile_id())
            or source_conversation.participant_two_id = (select public.current_profile_id()))
      )
    )
  );

drop policy if exists "Senders delete own messages for everyone" on public.messages;
create policy "Senders delete own messages for everyone"
  on public.messages for update to authenticated
  using (sender_id = (select public.current_profile_id()) and is_deleted = false)
  with check (
    sender_id = (select public.current_profile_id())
    and is_deleted = true and deleted_by = (select public.current_profile_id())
    and deleted_at is not null and content = '' and message_type = 'text'
    and attachment_path is null and attachment_mime_type is null
    and attachment_name is null and attachment_size is null
    and attachment_url is null and attachment_provider is null and attachment_slug is null
  );

grant update (
  is_deleted, deleted_at, deleted_by, content, message_type,
  attachment_path, attachment_mime_type, attachment_name, attachment_size,
  attachment_url, attachment_provider, attachment_slug
) on public.messages to authenticated;


-- Keep per-user inbox restoration live when the trigger clears hidden rows.
do $publication$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_catalog.pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'conversation_hides'
     ) then
    alter publication supabase_realtime add table public.conversation_hides;
  end if;
end;
$publication$;
