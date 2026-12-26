-- 022_msbte_k_scheme_computer_group_catalog.sql
-- Additive MSBTE K-scheme course metadata and verified course catalogue.
-- Sources: MSBTE K Scheme Learning & Assessment Schemes for the computer group,
-- Semesters I-VI (programme codes listed in each semester's scheme).
-- Existing subject IDs and note references are preserved by the unique-key upsert.

alter table public.subjects
  add column if not exists scheme text not null default 'K',
  add column if not exists abbreviation text,
  add column if not exists course_category text,
  add column if not exists is_elective boolean not null default false,
  add column if not exists elective_group text;

alter table public.subjects
  drop constraint if exists subjects_assessment_type_check;

alter table public.subjects
  add constraint subjects_assessment_type_check
  check (assessment_type in ('theory', 'practical', 'theory_practical', 'self_learning'));

with catalogue(
  semester_no, code, name, abbreviation, credits, assessment_type,
  course_category, is_elective, elective_group, branch_codes
) as (
  values
  -- Semester 1: AI / AN / BD / CM / CO / CW / DS / HA / IF / IH / SE programme group
  (1,'311302','Basic Mathematics','BMS',4,'theory','AEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (1,'311303','Communication Skills (English)','ENG',3,'theory_practical','AEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (1,'311305','Basic Science','BSC',5,'theory_practical','DSC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (1,'311001','Fundamentals of ICT','ICT',2,'practical','SEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (1,'311002','Engineering Workshop Practice (Computer Group)','WPC',2,'practical','SEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (1,'311003','Yoga and Meditation','YAM',1,'self_learning','VEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (1,'311008','Engineering Graphics (Electronics, Computer and Allied Branches)','EGP',3,'practical','DSC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),

  -- Semester 2: same computer-group programmes
  (2,'312301','Applied Mathematics','AMS',2,'theory','AEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (2,'312302','Basic Electrical and Electronics Engineering','BEE',5,'theory_practical','AEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (2,'312303','Programming in C','PIC',5,'theory_practical','AEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (2,'312001','Linux Basics','BLP',2,'practical','DSC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (2,'312002','Professional Communication','PCO',1,'practical','SEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (2,'312003','Social and Life Skills','SFS',1,'self_learning','VEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),
  (2,'312004','Web Page Designing','WPD',4,'practical','SEC',false,null,array['AI','AIML','CCBD','CM','CO','CSE','DS','IF','CS','CSIT']::text[]),

  -- Semester 3: CM / CO / CW / HA (CSE maps to MSBTE CW in this reference set)
  (3,'313301','Data Structure Using C','DSU',4,'theory_practical','DSC',false,null,array['CM','CO','CSE']::text[]),
  (3,'313302','Database Management System','DMS',5,'theory_practical','DSC',false,null,array['CM','CO','CSE']::text[]),
  (3,'313303','Digital Techniques','DTE',3,'theory_practical','DSC',false,null,array['CM','CO','CSE']::text[]),
  (3,'313304','Object Oriented Programming Using C++','OOP',5,'theory_practical','SEC',false,null,array['CM','CO','CSE']::text[]),
  (3,'313001','Computer Graphics','CGR',2,'practical','DSC',false,null,array['CM','CO','CSE']::text[]),
  (3,'313002','Essence of Indian Constitution','EIC',1,'self_learning','VEC',false,null,array['CM','CO','CSE']::text[]),

  -- Semester 4: CM / CO / CW / SE
  (4,'314301','Environmental Education and Sustainability','EES',2,'theory','VEC',false,null,array['CM','CO','CSE','CS']::text[]),
  (4,'314317','Java Programming','JPR',5,'theory_practical','AEC',false,null,array['CM','CO','CSE','CS']::text[]),
  (4,'314318','Data Communication and Computer Network','DCN',4,'theory_practical','DSC',false,null,array['CM','CO','CSE','CS']::text[]),
  (4,'314321','Microprocessor Programming','MIC',3,'theory_practical','DSC',false,null,array['CM','CO','CSE','CS']::text[]),
  (4,'314004','Python Programming','PWP',3,'practical','AEC',false,null,array['CM','CO','CSE','CS']::text[]),
  (4,'314005','UI/UX Design','UID',3,'practical','SEC',false,null,array['CM','CO','CSE','CS']::text[]),

  -- Semester 5: CM / CO / CW / SE. Elective 1 is any one.
  (5,'315319','Operating System','OSY',3,'theory_practical','DSC',false,null,array['CM','CO','CSE','CS']::text[]),
  (5,'315323','Software Engineering','STE',3,'theory_practical','DSC',false,null,array['CM','CO','CSE','CS']::text[]),
  (5,'315002','Entrepreneurship Development and Startups','ENDS',1,'practical','AEC',false,null,array['CM','CO','CSE','CS']::text[]),
  (5,'315003','Seminar and Project Initiation Course','SPI',1,'practical','AEC',false,null,array['CM','CO','CSE','CS']::text[]),
  (5,'315004','Internship (12 Weeks)','ITR',10,'practical','INP',false,null,array['CM','CO','CSE','CS']::text[]),
  (5,'315321','Advance Computer Network','ACN',2,'theory_practical','DSE',true,'Elective 1',array['CM','CO','CSE','CS']::text[]),
  (5,'315325','Cloud Computing','CLC',2,'theory_practical','DSE',true,'Elective 1',array['CM','CO','CSE','CS']::text[]),
  (5,'315326','Data Analytics','DAN',2,'theory_practical','DSE',true,'Elective 1',array['CM','CO','CSE','CS']::text[]),

  -- Semester 6: CO-specific scheme. Elective 2 is any one.
  (6,'315301','Management','MAN',2,'theory','AEC',false,null,array['CO']::text[]),
  (6,'316313','Emerging Trends in Computer Engineering and Information Technology','ETI',2,'theory','DSC',false,null,array['CO']::text[]),
  (6,'316314','Software Testing','SFT',4,'theory_practical','DSC',false,null,array['CO']::text[]),
  (6,'316005','Client Side Scripting','CSS',3,'practical','AEC',false,null,array['CO']::text[]),
  (6,'316006','Mobile Application Development','MAD',4,'practical','DSC',false,null,array['CO']::text[]),
  (6,'316004','Capstone Project','CPE',2,'practical','INP',false,null,array['CO']::text[]),
  (6,'316315','Digital Forensic and Hacking Techniques','DFH',3,'theory_practical','DSE',true,'Elective 2',array['CO']::text[]),
  (6,'316316','Machine Learning','MAL',3,'theory_practical','DSE',true,'Elective 2',array['CO']::text[]),
  (6,'316317','Network and Information Security','NIS',3,'theory_practical','DSE',true,'Elective 2',array['CO']::text[])
)
insert into public.subjects (
  board_id, branch_id, semester_id, code, name, credits, assessment_type,
  scheme, abbreviation, course_category, is_elective, elective_group, is_active
)
select
  brd.id,
  br.id,
  sem.id,
  c.code,
  c.name,
  c.credits,
  c.assessment_type,
  'K',
  c.abbreviation,
  c.course_category,
  c.is_elective,
  c.elective_group,
  true
from catalogue c
join public.branches br on br.code = any(c.branch_codes)
join public.semesters sem on sem.number = c.semester_no
join public.boards brd on brd.code = 'MSBTE'
on conflict (branch_id, semester_id, code) do update
set board_id = excluded.board_id,
    name = excluded.name,
    credits = excluded.credits,
    assessment_type = excluded.assessment_type,
    scheme = excluded.scheme,
    abbreviation = excluded.abbreviation,
    course_category = excluded.course_category,
    is_elective = excluded.is_elective,
    elective_group = excluded.elective_group,
    is_active = true;
