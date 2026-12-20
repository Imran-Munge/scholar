-- 018_chat_gif_messages.sql
-- Store KLIPY media references only; media is served directly from KLIPY.

alter table public.messages
  add column if not exists attachment_url text,
  add column if not exists attachment_provider text,
  add column if not exists attachment_slug text;

alter table public.messages
  drop constraint if exists messages_message_type_check;

alter table public.messages
  add constraint messages_message_type_check
  check (message_type in ('text', 'image', 'gif'));

alter table public.messages
  drop constraint if exists messages_attachment_url_check;

alter table public.messages
  add constraint messages_attachment_url_check
  check (
    attachment_url is null
    or (
      message_type = 'gif'
      and attachment_provider = 'klipy'
      and attachment_url ~ '^https://(static|static1|static2)\.klipy\.com/'
    )
  );

alter table public.messages
  drop constraint if exists messages_gif_metadata_check;

alter table public.messages
  add constraint messages_gif_metadata_check
  check (
    message_type <> 'gif'
    or (attachment_url is not null and attachment_provider = 'klipy')
  );
