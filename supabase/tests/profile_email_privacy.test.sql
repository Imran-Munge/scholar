begin;

select plan(2);

select ok(
  not has_column_privilege('authenticated', 'public.profiles', 'email', 'SELECT'),
  'authenticated users cannot select profile account email through the Data API'
);

select ok(
  has_column_privilege('authenticated', 'public.profiles', 'name', 'SELECT'),
  'authenticated users can still read public student profile names'
);

select * from finish();

rollback;
