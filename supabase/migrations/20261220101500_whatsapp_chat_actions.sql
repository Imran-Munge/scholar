-- WhatsApp-style chat actions: per-user chat hiding, message tombstones, replies and forwards.
-- Additive only: existing messages and conversations remain intact.

alter table public.conversations
  add column if not exists participant_one_hidden_at timestamptz,
  add column if not exists participant_two_hidden_at timestamptz;

alter table public.messages
  add column if not exists is_deleted boolean not null default false,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles(id) on delete set null,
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

drop policy if exists "Participants hide own conversations" on public.conversations;
create policy "Participants hide own conversations"
  on public.conversations for update to authenticated
  using (participant_one_id = (select public.current_profile_id())
    or participant_two_id = (select public.current_profile_id()))
  with check (participant_one_id = (select public.current_profile_id())
    or participant_two_id = (select public.current_profile_id()));

grant update (participant_one_hidden_at, participant_two_hidden_at)
  on public.conversations to authenticated;
