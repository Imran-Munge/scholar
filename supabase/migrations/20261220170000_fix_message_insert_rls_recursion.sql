-- Message INSERT policies must not query public.messages directly:
-- PostgreSQL evaluates the policy against the target table and detects infinite recursion.
-- These SECURITY DEFINER helpers perform narrowly-scoped reference checks without re-entering message RLS.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.can_reply_to_message(
  p_message_id uuid,
  p_conversation_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.messages as referenced
    where referenced.id = p_message_id
      and referenced.conversation_id = p_conversation_id
      and referenced.is_deleted = false
  );
$function$;

create or replace function private.can_forward_message(p_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.messages as referenced
    join public.conversations as source_conversation
      on source_conversation.id = referenced.conversation_id
    where referenced.id = p_message_id
      and referenced.is_deleted = false
      and (
        source_conversation.participant_one_id = public.current_profile_id()
        or source_conversation.participant_two_id = public.current_profile_id()
      )
  );
$function$;

revoke all on function private.can_reply_to_message(uuid, uuid) from public, anon, authenticated;
revoke all on function private.can_forward_message(uuid) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.can_reply_to_message(uuid, uuid) to authenticated;
grant execute on function private.can_forward_message(uuid) to authenticated;

drop policy if exists "Participants send messages if not blocked" on public.messages;
create policy "Participants send messages if not blocked"
  on public.messages
  for insert
  to authenticated
  with check (
    sender_id = (select public.current_profile_id())
    and is_deleted = false
    and deleted_at is null
    and deleted_by is null
    and exists (
      select 1
      from public.conversations as conversation
      where conversation.id = messages.conversation_id
        and (
          conversation.participant_one_id = (select public.current_profile_id())
          or conversation.participant_two_id = (select public.current_profile_id())
        )
        and not public.is_blocked_pair(
          conversation.participant_one_id,
          conversation.participant_two_id
        )
    )
    and (
      messages.reply_to_message_id is null
      or private.can_reply_to_message(
        messages.reply_to_message_id,
        messages.conversation_id
      )
    )
    and (
      messages.forwarded_from_message_id is null
      or private.can_forward_message(messages.forwarded_from_message_id)
    )
  );
