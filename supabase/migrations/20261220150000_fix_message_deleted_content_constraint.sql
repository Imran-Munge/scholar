-- Keep message content non-empty while allowing the canonical deleted-message tombstone.
-- The previous deleted-state constraint required content = '', which contradicts messages_content_check.

alter table public.messages
  drop constraint if exists messages_deleted_state_check;

alter table public.messages
  add constraint messages_deleted_state_check
  check (
    (is_deleted = false and deleted_at is null and deleted_by is null)
    or
    (is_deleted = true
      and deleted_at is not null
      and deleted_by is not null
      and content = 'This message was deleted'
      and message_type = 'text'
      and attachment_path is null
      and attachment_mime_type is null
      and attachment_name is null
      and attachment_size is null
      and attachment_url is null
      and attachment_provider is null
      and attachment_slug is null)
  );

drop policy if exists "Senders delete own messages for everyone" on public.messages;
create policy "Senders delete own messages for everyone"
  on public.messages for update to authenticated
  using (
    sender_id = (select public.current_profile_id())
    and is_deleted = false
  )
  with check (
    sender_id = (select public.current_profile_id())
    and is_deleted = true
    and deleted_by = (select public.current_profile_id())
    and deleted_at is not null
    and content = 'This message was deleted'
    and message_type = 'text'
    and attachment_path is null
    and attachment_mime_type is null
    and attachment_name is null
    and attachment_size is null
    and attachment_url is null
    and attachment_provider is null
    and attachment_slug is null
  );
