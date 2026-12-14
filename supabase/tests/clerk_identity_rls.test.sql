begin;

select plan(13);

insert into public.profiles (id, name, username, email, role)
values
  ('99999999-0000-4000-8000-000000000001', 'Test A', 'test_clerk_a', null, 'student'),
  ('99999999-0000-4000-8000-000000000002', 'Test B', 'test_clerk_b', null, 'student');

insert into public.clerk_identities (issuer, subject, profile_id)
values
  ('https://flying-terrapin-1935.clerk.accounts.dev', 'clerk_test_user_a', '99999999-0000-4000-8000-000000000001'),
  ('https://flying-terrapin-1935.clerk.accounts.dev', 'clerk_test_user_b', '99999999-0000-4000-8000-000000000002');

insert into public.study_plans (id, user_id, title, target_date)
values
  ('99999999-0000-4000-8000-000000000011', '99999999-0000-4000-8000-000000000001', 'Private plan A', '2030-01-01'),
  ('99999999-0000-4000-8000-000000000012', '99999999-0000-4000-8000-000000000002', 'Private plan B', '2030-01-01');

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"iss":"https://flying-terrapin-1935.clerk.accounts.dev","sub":"clerk_test_user_a","role":"authenticated"}',
  true
);

select is(
  public.current_profile_id(),
  '99999999-0000-4000-8000-000000000001'::uuid,
  'verified Clerk subject maps to its existing UUID profile'
);
select is(
  (select count(*) from public.study_plans where user_id = '99999999-0000-4000-8000-000000000001'),
  1::bigint,
  'user can read their own protected rows'
);
select is(
  (select count(*) from public.study_plans where user_id = '99999999-0000-4000-8000-000000000002'),
  0::bigint,
  'user cannot read another identity protected rows'
);
select throws_ok(
  $$select * from public.clerk_identities$$,
  '42501',
  null,
  'identity mapping table is not directly readable'
);
select throws_ok(
  $$select email from public.profiles where id = '99999999-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'private profile email remains inaccessible'
);
select throws_ok(
  $$update public.profiles set role = 'admin' where id = '99999999-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'user cannot elevate their profile role'
);
select is(
  (with changed as (
    update public.study_plans
    set title = 'tampered'
    where id = '99999999-0000-4000-8000-000000000012'
    returning id
  ) select count(*) from changed),
  0::bigint,
  'user cannot update another identity protected rows'
);
select is(
  (with removed as (
    delete from public.study_plans
    where id = '99999999-0000-4000-8000-000000000012'
    returning id
  ) select count(*) from removed),
  0::bigint,
  'user cannot delete another identity protected rows'
);
select throws_ok(
  $$insert into public.profiles (id, name, username, email, role) values ('99999999-0000-4000-8000-000000000003', 'Spoof', 'test_spoof', null, 'admin')$$,
  '42501',
  null,
  'clients cannot create profiles or choose their role'
);

select set_config(
  'request.jwt.claims',
  '{"iss":"https://flying-terrapin-1935.clerk.accounts.dev","sub":"clerk_test_user_b","role":"authenticated"}',
  true
);
select is(
  public.current_profile_id(),
  '99999999-0000-4000-8000-000000000002'::uuid,
  'second Clerk subject maps to its own UUID profile'
);
select is(
  (select count(*) from public.study_plans where user_id = '99999999-0000-4000-8000-000000000001'),
  0::bigint,
  'second identity cannot read the first identity protected rows'
);

select set_config(
  'request.jwt.claims',
  '{"iss":"https://flying-terrapin-1935.clerk.accounts.dev","sub":"clerk_test_user_c","role":"authenticated"}',
  true
);
select is(
  public.ensure_clerk_profile('Test C', 'test_clerk_c'),
  public.ensure_clerk_profile('Modified name', 'different_username'),
  'profile provisioning is idempotent for a Clerk subject'
);
select is(
  (select role::text
   from public.profiles
   where id = public.ensure_clerk_profile('Test C', 'test_clerk_c')),
  'student',
  'new identities receive only the student role'
);

select * from finish();
rollback;
