-- Identity-safe read API and serialized toggle for note usefulness votes.
create or replace function public.get_my_note_useful_votes()
returns table(note_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
begin
  if auth.jwt() ->> 'role' is distinct from 'authenticated' then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  v_profile_id := public.current_profile_id();
  if v_profile_id is null then
    raise exception 'Your Backbench profile is not eligible to vote. Check that your account is verified and at least 18 years old.' using errcode = '42501';
  end if;

  return query
    select votes.note_id
    from public.note_useful_votes as votes
    where votes.user_id = v_profile_id;
end;
$$;

create or replace function public.toggle_note_useful_vote(p_note_id uuid)
returns table(voted boolean, useful_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_voted boolean;
  v_count integer;
begin
  if auth.jwt() ->> 'role' is distinct from 'authenticated' then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  v_profile_id := public.current_profile_id();
  if v_profile_id is null then
    raise exception 'Your Backbench profile is not eligible to vote. Check that your account is verified and at least 18 years old.' using errcode = '42501';
  end if;

  -- Serialize toggles for a note so simultaneous clicks/tabs cannot race.
  perform 1 from public.notes where id = p_note_id for update;
  if not found then
    raise exception 'Note not found.' using errcode = 'P0002';
  end if;

  delete from public.note_useful_votes
  where note_id = p_note_id and user_id = v_profile_id;

  if found then
    v_voted := false;
  else
    insert into public.note_useful_votes(note_id, user_id)
    values (p_note_id, v_profile_id)
    on conflict (note_id, user_id) do nothing;
    v_voted := found;
  end if;

  select n.useful_count into v_count
  from public.notes n where n.id = p_note_id;

  return query select v_voted, coalesce(v_count, 0);
end;
$$;

revoke all on function public.get_my_note_useful_votes() from public, anon;
grant execute on function public.get_my_note_useful_votes() to authenticated;
revoke all on function public.toggle_note_useful_vote(uuid) from public, anon;
grant execute on function public.toggle_note_useful_vote(uuid) to authenticated;
