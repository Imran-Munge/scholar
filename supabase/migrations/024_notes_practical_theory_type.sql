-- 024_notes_practical_theory_type.sql
-- Persist a clear Theory / Practical classification for every uploaded note.
alter table public.notes
  add column if not exists note_type text not null default 'theory';

alter table public.notes
  drop constraint if exists notes_note_type_check;

alter table public.notes
  add constraint notes_note_type_check
  check (note_type in ('theory', 'practical'));

-- Backfill existing notes from their subject's curriculum assessment type.
update public.notes as n
set note_type = case
  when s.assessment_type = 'practical' then 'practical'
  else 'theory'
end
from public.subjects as s
where n.subject_id = s.id;

create index if not exists idx_notes_type_created
  on public.notes (note_type, created_at desc);
