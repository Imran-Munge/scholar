-- Add MSBTE K-scheme subject assessment metadata and seed CO semester 6.
-- Source: MSBTE Learning & Assessment Scheme, Diploma in Computer Engineering,
-- K Scheme, Semester VI, effective AY 2023-24 (scheme copy dated 06-Nov-2026).
alter table public.subjects
  add column if not exists assessment_type text not null default 'theory';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.subjects'::regclass
      and conname = 'subjects_assessment_type_check'
  ) then
    alter table public.subjects
      add constraint subjects_assessment_type_check
      check (assessment_type in ('theory', 'practical', 'theory_practical'));
  end if;
end $$;

with msbte as (
  select id from public.boards where code = 'MSBTE' limit 1
),
co as (
  select id from public.branches where code = 'CO' limit 1
),
sem as (
  select id from public.semesters where number = 6 limit 1
),
catalog(code, name, credits, assessment_type) as (
  values
    ('315301', 'Management', 2, 'theory'),
    ('316313', 'Emerging Trends in Computer Engineering and Information Technology', 2, 'theory'),
    ('316314', 'Software Testing', 4, 'theory_practical'),
    ('316005', 'Client Side Scripting', 3, 'practical'),
    ('316006', 'Mobile Application Development', 4, 'practical'),
    ('316004', 'Capstone Project', 2, 'practical'),
    ('316315', 'Digital Forensic and Hacking Techniques', 3, 'theory_practical'),
    ('316316', 'Machine Learning', 3, 'theory_practical'),
    ('316317', 'Network and Information Security', 3, 'theory_practical'),
    ('316375', 'RESTful Web Designing and Internet Data Exchange', 3, 'theory_practical')
)
insert into public.subjects (board_id, branch_id, semester_id, code, name, credits, assessment_type, is_active)
select msbte.id, co.id, sem.id, catalog.code, catalog.name, catalog.credits, catalog.assessment_type, true
from catalog cross join msbte cross join co cross join sem
on conflict (branch_id, semester_id, code) do update
set board_id = excluded.board_id,
    name = excluded.name,
    credits = excluded.credits,
    assessment_type = excluded.assessment_type,
    is_active = true;
