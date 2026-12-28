-- Limit authenticated profile reads to fields intended for the student directory.
-- Account email remains available to trusted database functions and administrators,
-- but is not selectable directly through the browser-facing Data API.

revoke select on table public.profiles from anon, authenticated;

grant select (
  id,
  name,
  username,
  role,
  board_id,
  college_id,
  course_id,
  branch_id,
  year_id,
  semester_id,
  headline,
  bio,
  avatar_path,
  avatar_url,
  github_url,
  linkedin_url,
  portfolio_url,
  points,
  is_verified,
  created_at,
  updated_at
) on table public.profiles to authenticated;
