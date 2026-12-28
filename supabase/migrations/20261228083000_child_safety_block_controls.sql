-- Child-safety baseline: keep block-list ownership aligned with Clerk-backed
-- profile identity rather than Supabase auth.uid(), which is not the app profile ID.
-- This migration does not create an age-verification or parental-consent mechanism.

drop policy if exists "Users manage own blocks" on public.blocks;
drop policy if exists "Users read own blocks" on public.blocks;
drop policy if exists "Users create own blocks" on public.blocks;
drop policy if exists "Users delete own blocks" on public.blocks;

alter table public.blocks enable row level security;
revoke all on public.blocks from public, anon, authenticated;
grant select, insert, delete on public.blocks to authenticated;

create policy "Users read their own block list"
  on public.blocks for select to authenticated
  using (blocker_id = (select public.current_profile_id()));

create policy "Users block other profiles"
  on public.blocks for insert to authenticated
  with check (
    blocker_id = (select public.current_profile_id())
    and blocked_id <> (select public.current_profile_id())
    and exists (
      select 1
      from public.profiles target
      where target.id = blocked_id
    )
  );

create policy "Users unblock profiles they blocked"
  on public.blocks for delete to authenticated
  using (blocker_id = (select public.current_profile_id()));

-- Explicitly prevent client-side changes to block ownership or target IDs.
revoke update on public.blocks from public, anon, authenticated;
