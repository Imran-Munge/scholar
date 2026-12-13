begin;

select plan(28);

select ok(
  not has_function_privilege('anon', 'public.admin_list_users(text,text,text,integer,integer)', 'execute'),
  'anonymous role has no default EXECUTE grant on privileged functions'
);
select ok(
  has_function_privilege('authenticated', 'public.admin_list_users(text,text,text,integer,integer)', 'execute'),
  'authenticated role can invoke guarded administrative RPCs'
);
select ok(
  not has_function_privilege('authenticated', 'public.bootstrap_super_admin(text,text)', 'execute'),
  'authenticated role cannot invoke the owner bootstrap RPC'
);
select ok(
  has_function_privilege('service_role', 'public.bootstrap_super_admin(text,text)', 'execute'),
  'only the service role can invoke the owner bootstrap RPC'
);

insert into public.profiles (id, name, username, email, role)
values
  ('99999999-0000-4000-8000-000000000101', 'RBAC Student A', 'rbac_student_a', null, 'student'),
  ('99999999-0000-4000-8000-000000000102', 'RBAC Student B', 'rbac_student_b', null, 'student'),
  ('99999999-0000-4000-8000-000000000103', 'RBAC Ambassador', 'rbac_ambassador', null, 'student'),
  ('99999999-0000-4000-8000-000000000104', 'RBAC Admin', 'rbac_admin', null, 'admin'),
  ('99999999-0000-4000-8000-000000000105', 'RBAC Owner', 'rbac_owner', null, 'student'),
  ('99999999-0000-4000-8000-000000000106', 'RBAC New Admin', 'rbac_new_admin', null, 'student');

insert into public.clerk_identities (issuer, subject, profile_id)
values
  ('https://rbac-tests.clerk.example', 'rbac_student_a', '99999999-0000-4000-8000-000000000101'),
  ('https://rbac-tests.clerk.example', 'rbac_student_b', '99999999-0000-4000-8000-000000000102'),
  ('https://rbac-tests.clerk.example', 'rbac_ambassador', '99999999-0000-4000-8000-000000000103'),
  ('https://rbac-tests.clerk.example', 'rbac_admin', '99999999-0000-4000-8000-000000000104'),
  ('https://rbac-tests.clerk.example', 'rbac_owner', '99999999-0000-4000-8000-000000000105'),
  ('https://rbac-tests.clerk.example', 'rbac_new_admin', '99999999-0000-4000-8000-000000000106');

insert into public.platform_role_assignments (profile_id, role_key, granted_by, is_permanent)
values
  ('99999999-0000-4000-8000-000000000103', 'AMBASSADOR', '99999999-0000-4000-8000-000000000104', false),
  ('99999999-0000-4000-8000-000000000104', 'ADMIN', null, false),
  ('99999999-0000-4000-8000-000000000105', 'SUPER_ADMIN', null, true);

insert into public.study_plans (id, user_id, title, target_date)
values
  ('99999999-0000-4000-8000-000000000111', '99999999-0000-4000-8000-000000000101', 'RBAC private plan A', '2030-01-01'),
  ('99999999-0000-4000-8000-000000000112', '99999999-0000-4000-8000-000000000102', 'RBAC private plan B', '2030-01-01');

insert into public.notes (id, title, author_id, file_path, file_url, file_name)
values (
  '99999999-0000-4000-8000-000000000121',
  'RBAC moderation test note',
  '99999999-0000-4000-8000-000000000101',
  '99999999-0000-4000-8000-000000000101/test.pdf',
  'https://storage.example/test.pdf',
  'test.pdf'
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"iss":"https://rbac-tests.clerk.example","sub":"rbac_student_a","role":"authenticated"}',
  true
);
select is(public.current_profile_id(), '99999999-0000-4000-8000-000000000101'::uuid, 'student identity maps to its own profile');
select ok(not public.has_permission('admin.dashboard.view'), 'student has no administrative permission');
select throws_ok($$select public.admin_dashboard_summary()$$, '42501', null, 'student cannot view the admin dashboard');
select throws_ok(
  $$select public.admin_change_platform_role('99999999-0000-4000-8000-000000000101', 'ADMIN', 'self escalation')$$,
  '42501',
  null,
  'student cannot grant themselves an administrative role'
);
select throws_ok($$select * from public.admin_list_users()$$, '42501', null, 'student cannot list registered users');
select is(
  (select count(*) from public.study_plans where user_id = '99999999-0000-4000-8000-000000000102'),
  0::bigint,
  'student cannot read another profile private data'
);
select throws_ok(
  $$update public.notes set is_hidden = true where id = '99999999-0000-4000-8000-000000000121'$$,
  '42501',
  null,
  'content owner cannot bypass moderation by hiding or unhiding directly'
);
select throws_ok(
  $$insert into public.notes (title, author_id, file_path, file_url, file_name, is_verified) values ('Self-approved upload', '99999999-0000-4000-8000-000000000101', 'self/approved.pdf', 'https://storage.example/self.pdf', 'approved.pdf', true)$$,
  '42501',
  null,
  'content owner cannot self-approve a new upload'
);

select set_config(
  'request.jwt.claims',
  '{"iss":"https://rbac-tests.clerk.example","sub":"rbac_ambassador","role":"authenticated"}',
  true
);
select ok(public.has_permission('ambassador.dashboard.view'), 'ambassador receives delegated dashboard permission');
select ok(not public.has_permission('admin.users.view'), 'ambassador has no user-directory permission');
select throws_ok(
  $$select public.admin_suspend_user('99999999-0000-4000-8000-000000000101', 'unauthorized suspension', null)$$,
  '42501',
  null,
  'ambassador cannot suspend accounts'
);
select throws_ok(
  $$select public.admin_change_platform_role('99999999-0000-4000-8000-000000000101', 'ADMIN', 'unauthorized promotion')$$,
  '42501',
  null,
  'ambassador cannot assign privileged roles'
);

select set_config(
  'request.jwt.claims',
  '{"iss":"https://rbac-tests.clerk.example","sub":"rbac_admin","role":"authenticated"}',
  true
);
select ok(public.has_permission('admin.dashboard.view'), 'admin receives administrative dashboard permission');
select throws_ok(
  $$select public.admin_change_platform_role('99999999-0000-4000-8000-000000000101', 'ADMIN', 'admin privilege escalation')$$,
  '42501',
  null,
  'admin cannot grant an Admin role'
);
select is(
  public.admin_change_platform_role('99999999-0000-4000-8000-000000000101', 'AMBASSADOR', 'verified student contribution'),
  'AMBASSADOR',
  'admin may promote a student to Ambassador'
);
select throws_ok(
  $$select public.admin_change_platform_role('99999999-0000-4000-8000-000000000105', 'STUDENT', 'demote owner')$$,
  '42501',
  null,
  'admin cannot demote the permanent Super Admin'
);
select throws_ok(
  $$select public.admin_suspend_user('99999999-0000-4000-8000-000000000105', 'suspend owner', null)$$,
  '42501',
  null,
  'admin cannot suspend the permanent Super Admin'
);
select lives_ok(
  $$select public.admin_suspend_user('99999999-0000-4000-8000-000000000102', 'repeat safety violations', 24)$$,
  'admin may suspend a student with a recorded duration and reason'
);

select set_config(
  'request.jwt.claims',
  '{"iss":"https://rbac-tests.clerk.example","sub":"rbac_student_b","role":"authenticated"}',
  true
);
select is(public.current_profile_id(), null::uuid, 'suspended identity is invalidated for protected RLS access');
select is((public.my_account_status() ->> 'suspended')::boolean, true, 'suspended user can see their suspension status');

select set_config(
  'request.jwt.claims',
  '{"iss":"https://rbac-tests.clerk.example","sub":"rbac_owner","role":"authenticated"}',
  true
);
select is(
  public.admin_change_platform_role('99999999-0000-4000-8000-000000000106', 'ADMIN', 'platform administration needed'),
  'ADMIN',
  'Super Admin may assign Admin role'
);
select is(
  public.admin_change_platform_role('99999999-0000-4000-8000-000000000106', 'STUDENT', 'administrator access ended'),
  'STUDENT',
  'Super Admin may revoke Admin role'
);

reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);
set local role service_role;
select lives_ok(
  $$select public.bootstrap_super_admin('https://rbac-tests.clerk.example', 'rbac_owner')$$,
  'service role may idempotently bootstrap the configured owner'
);
reset role;
select is(
  (select is_permanent from public.platform_role_assignments where profile_id = '99999999-0000-4000-8000-000000000105'),
  true,
  'owner bootstrap preserves the permanent Super Admin assignment'
);

select * from finish();
rollback;
