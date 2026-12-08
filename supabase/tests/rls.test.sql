begin;
create extension if not exists pgtap with schema extensions;

select plan(35);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres)
-- admin A, teacher T1 (section S1, student X), teacher T2 (section S2, student Y)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('bbbbbbbb-0000-4000-8000-0000000000a0', 'rls-admin@test.local'),
  ('bbbbbbbb-0000-4000-8000-0000000000a1', 'rls-t1@test.local'),
  ('bbbbbbbb-0000-4000-8000-0000000000a2', 'rls-t2@test.local');

update public.profiles set role = 'admin' where id = 'bbbbbbbb-0000-4000-8000-0000000000a0';

insert into public.sections (id, code, name, teacher_id) values
  ('bbbbbbbb-0000-4000-8000-0000000000c1', 'RLS-S1', 'S1', 'bbbbbbbb-0000-4000-8000-0000000000a1'),
  ('bbbbbbbb-0000-4000-8000-0000000000c2', 'RLS-S2', 'S2', 'bbbbbbbb-0000-4000-8000-0000000000a2');

insert into public.students (id, student_no, full_name, card_uid) values
  ('bbbbbbbb-0000-4000-8000-0000000000e1', 'RLS-X', 'Student X', 'BBCCDD01'),
  ('bbbbbbbb-0000-4000-8000-0000000000e2', 'RLS-Y', 'Student Y', 'BBCCDD02');

insert into public.enrollments (section_id, student_id) values
  ('bbbbbbbb-0000-4000-8000-0000000000c1', 'bbbbbbbb-0000-4000-8000-0000000000e1'),
  ('bbbbbbbb-0000-4000-8000-0000000000c2', 'bbbbbbbb-0000-4000-8000-0000000000e2');

insert into public.devices (id, name, section_id, key_hash) values
  ('bbbbbbbb-0000-4000-8000-0000000000d1', 'rls-d1', 'bbbbbbbb-0000-4000-8000-0000000000c1',
   encode(extensions.digest('rls-k1', 'sha256'), 'hex'));

insert into public.attendance_events (section_id, card_uid, student_id, status, direction) values
  ('bbbbbbbb-0000-4000-8000-0000000000c1', 'BBCCDD01', 'bbbbbbbb-0000-4000-8000-0000000000e1', 'ok', 'in'),
  ('bbbbbbbb-0000-4000-8000-0000000000c2', 'BBCCDD02', 'bbbbbbbb-0000-4000-8000-0000000000e2', 'ok', 'in');

-- ---------------------------------------------------------------------------
-- Teacher T1
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-0000-4000-8000-0000000000a1","role":"authenticated"}', true);

select results_eq($$ select id from public.sections $$,
  $$ values ('bbbbbbbb-0000-4000-8000-0000000000c1'::uuid) $$, 'teacher sees only own section');
select results_eq($$ select id from public.students $$,
  $$ values ('bbbbbbbb-0000-4000-8000-0000000000e1'::uuid) $$, 'teacher sees only own students');
select results_eq($$ select section_id from public.enrollments $$,
  $$ values ('bbbbbbbb-0000-4000-8000-0000000000c1'::uuid) $$, 'teacher sees only own enrollments');
select results_eq($$ select distinct section_id from public.attendance_events $$,
  $$ values ('bbbbbbbb-0000-4000-8000-0000000000c1'::uuid) $$, 'teacher sees only own section events');
select results_eq($$ select distinct section_id from public.daily_attendance $$,
  $$ values ('bbbbbbbb-0000-4000-8000-0000000000c1'::uuid) $$, 'teacher daily_attendance limited to own section');
select results_eq($$ select id from public.profiles $$,
  $$ values ('bbbbbbbb-0000-4000-8000-0000000000a1'::uuid) $$, 'teacher sees only own profile');
select is_empty($$ select id from public.devices $$, 'teacher sees no devices');

select throws_ok($$ insert into public.students (student_no, full_name) values ('RLS-Z', 'Z') $$,
  '42501'::char(5), null::text, 'teacher cannot insert students');
select throws_ok($$ insert into public.attendance_events (section_id, card_uid, status) values
  ('bbbbbbbb-0000-4000-8000-0000000000c1', 'BBCCDD09', 'unknown_card') $$,
  '42501'::char(5), null::text, 'teacher cannot insert events');
select is_empty($$ update public.sections set name = 'hacked' returning id $$, 'teacher cannot update sections');
select is_empty($$ delete from public.attendance_events returning id $$, 'teacher cannot delete events');
select is_empty($$ update public.profiles set role = 'admin' returning id $$, 'teacher cannot change own role');
select throws_ok($$ select public.create_device('x', 'bbbbbbbb-0000-4000-8000-0000000000c1') $$,
  '42501'::char(5), 'admin only', 'teacher cannot create_device');
select throws_ok($$ select key_hash from public.devices $$,
  '42501'::char(5), null::text, 'teacher cannot read key_hash');
select throws_ok($$ select public.record_tap('BBCCDD01', 'rls-k1') $$,
  '42501'::char(5), null::text, 'authenticated cannot execute record_tap');

reset role;

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-0000-4000-8000-0000000000a0","role":"authenticated"}', true);

select is((select count(*)::int from public.sections where code in ('RLS-S1', 'RLS-S2')), 2, 'admin sees all sections');
select is((select count(*)::int from public.students where student_no in ('RLS-X', 'RLS-Y')), 2, 'admin sees all students');
select is((select count(*)::int from public.attendance_events where card_uid in ('BBCCDD01', 'BBCCDD02')), 2, 'admin sees all events');
select lives_ok($$ insert into public.students (student_no, full_name, card_uid) values ('RLS-Z', 'Student Z', 'BBCCDD03') $$,
  'admin can insert students');
select isnt_empty($$ update public.sections set name = 'S2 renamed'
  where id = 'bbbbbbbb-0000-4000-8000-0000000000c2' returning id $$, 'admin can update sections');
select isnt_empty($$ update public.profiles set full_name = 'T2'
  where id = 'bbbbbbbb-0000-4000-8000-0000000000a2' returning id $$, 'admin can update profiles');
select isnt_empty($$ select id, name, section_id from public.devices
  where id = 'bbbbbbbb-0000-4000-8000-0000000000d1' $$, 'admin can list devices');
select is(length(public.create_device('rls-new', 'bbbbbbbb-0000-4000-8000-0000000000c2') ->> 'device_key'), 48,
  'create_device returns 48-char key');
select throws_ok($$ select key_hash from public.devices $$,
  '42501'::char(5), null::text, 'admin cannot read key_hash');

reset role;

select is(
  (select length(key_hash) from public.devices where name = 'rls-new'),
  64, 'create_device stored SHA-256 hash');

-- ---------------------------------------------------------------------------
-- Anon (publishable key)
-- ---------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok($$ select 1 from public.profiles $$,          '42501'::char(5), null::text, 'anon cannot select profiles');
select throws_ok($$ select 1 from public.students $$,          '42501'::char(5), null::text, 'anon cannot select students');
select throws_ok($$ select 1 from public.sections $$,          '42501'::char(5), null::text, 'anon cannot select sections');
select throws_ok($$ select 1 from public.enrollments $$,       '42501'::char(5), null::text, 'anon cannot select enrollments');
select throws_ok($$ select 1 from public.devices $$,           '42501'::char(5), null::text, 'anon cannot select devices');
select throws_ok($$ select 1 from public.attendance_events $$, '42501'::char(5), null::text, 'anon cannot select events');
select throws_ok($$ select 1 from public.daily_attendance $$,  '42501'::char(5), null::text, 'anon cannot select daily_attendance');
select throws_ok($$ insert into public.attendance_events (section_id, card_uid, status) values
  ('bbbbbbbb-0000-4000-8000-0000000000c1', 'BBCCDD09', 'unknown_card') $$,
  '42501'::char(5), null::text, 'anon cannot insert events');
select throws_ok($$ select public.create_device('x', 'bbbbbbbb-0000-4000-8000-0000000000c1') $$,
  '42501'::char(5), null::text, 'anon cannot execute create_device');
select is(public.record_tap('BBCCDDF1', 'rls-k1') ->> 'status', 'unknown_card', 'anon can execute record_tap');

reset role;

select * from finish();
rollback;
