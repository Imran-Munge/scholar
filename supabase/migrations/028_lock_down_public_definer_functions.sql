-- Keep trigger/event-trigger entry points private. PostgreSQL invokes these
-- through their registered triggers; clients must not call them as RPCs.
revoke all on function public.bump_conversation_last_message() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.prevent_education_storage_metadata_changes() from public, anon, authenticated;
revoke all on function public.protect_notes_columns() from public, anon, authenticated;
revoke all on function public.protect_question_papers_columns() from public, anon, authenticated;
revoke all on function public.protect_unit_papers_columns() from public, anon, authenticated;
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
revoke all on function public.sync_note_useful_count() from public, anon, authenticated;

-- These are authenticated application RPCs; do not expose them to anonymous users.
revoke all on function public.increment_note_downloads(uuid) from public, anon;
grant execute on function public.increment_note_downloads(uuid) to authenticated;
revoke all on function public.increment_question_paper_downloads(uuid) from public, anon;
grant execute on function public.increment_question_paper_downloads(uuid) to authenticated;
revoke all on function public.increment_unit_paper_downloads(uuid) from public, anon;
grant execute on function public.increment_unit_paper_downloads(uuid) to authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Pin trigger helper search paths to the system catalog to remove mutable-path warnings.
alter function public.set_updated_at() set search_path = '';
alter function public.sync_semester_fields() set search_path = '';
