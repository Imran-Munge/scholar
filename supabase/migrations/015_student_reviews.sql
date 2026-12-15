create table if not exists public.student_reviews (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  review_text text not null check (char_length(btrim(review_text)) between 10 and 1200),
  identity_consent boolean not null default false,
  show_email boolean not null default false,
  public_email text,
  display_name text not null,
  avatar_url text,
  academic_year text,
  department text,
  college_name text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint student_reviews_email_opt_in_check
    check (
      (show_email and public_email is not null)
      or (not show_email and public_email is null)
    ),
  constraint student_reviews_public_email_format_check
    check (
      public_email is null
      or (
        char_length(public_email) <= 254
        and public_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
      )
    )
);

create index if not exists idx_student_reviews_created_at
  on public.student_reviews(created_at desc);
create index if not exists idx_student_reviews_author
  on public.student_reviews(author_id);

alter table public.student_reviews enable row level security;

create or replace function public.prepare_student_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_profile_id uuid := public.current_profile_id();
  v_profile record;
begin
  if auth.jwt() ->> 'role' is distinct from 'authenticated' or v_profile_id is null then
    raise exception 'A signed-in Backbench account is required to post a review.'
      using errcode = '42501';
  end if;

  if new.identity_consent is not true then
    raise exception 'Public identity consent is required to post a review.'
      using errcode = '42501';
  end if;

  select
    profile.name,
    profile.avatar_url,
    diploma_year.name as academic_year,
    branch.name as department,
    college.name as college_name
  into v_profile
  from public.profiles profile
  left join public.diploma_years diploma_year on diploma_year.id = profile.year_id
  left join public.branches branch on branch.id = profile.branch_id
  left join public.colleges college on college.id = profile.college_id
  where profile.id = v_profile_id;

  if not found then
    raise exception 'The signed-in account does not have a Backbench profile.'
      using errcode = '23503';
  end if;

  new.author_id := v_profile_id;
  new.display_name := coalesce(nullif(pg_catalog.btrim(v_profile.name), ''), 'Student');
  new.avatar_url := v_profile.avatar_url;
  new.academic_year := v_profile.academic_year;
  new.department := v_profile.department;
  new.college_name := v_profile.college_name;

  if new.show_email then
    new.public_email := nullif(pg_catalog.lower(pg_catalog.btrim(new.public_email)), '');
    if new.public_email is null then
      raise exception 'Choose a valid account email before making it public.'
        using errcode = '22023';
    end if;
  else
    new.public_email := null;
  end if;

  new.review_text := pg_catalog.btrim(new.review_text);
  return new;
end;
$function$;

revoke all on function public.prepare_student_review() from public, anon, authenticated;

drop trigger if exists trg_prepare_student_review on public.student_reviews;
create trigger trg_prepare_student_review
  before insert on public.student_reviews
  for each row execute function public.prepare_student_review();

drop policy if exists "Anyone can read student reviews" on public.student_reviews;
create policy "Anyone can read student reviews"
  on public.student_reviews for select to anon, authenticated
  using (true);

drop policy if exists "Signed-in users can add student reviews" on public.student_reviews;
create policy "Signed-in users can add student reviews"
  on public.student_reviews for insert to authenticated
  with check (
    author_id = public.current_profile_id()
    and identity_consent is true
  );

drop policy if exists "Authors can remove their own student reviews" on public.student_reviews;
create policy "Authors can remove their own student reviews"
  on public.student_reviews for delete to authenticated
  using (author_id = public.current_profile_id());

revoke all on public.student_reviews from public, anon, authenticated;
grant select (
  id,
  author_id,
  rating,
  review_text,
  public_email,
  display_name,
  avatar_url,
  academic_year,
  department,
  college_name,
  created_at
) on public.student_reviews to anon, authenticated;
grant insert (rating, review_text, identity_consent, show_email, public_email)
  on public.student_reviews to authenticated;
grant delete on public.student_reviews to authenticated;
