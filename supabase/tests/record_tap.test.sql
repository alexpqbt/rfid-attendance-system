begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'rt-teacher@test.local');

insert into public.sections (id, code, name, teacher_id, active) values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'RT-ACTIVE',   'Active',   'aaaaaaaa-0000-4000-8000-000000000001', true),
  ('aaaaaaaa-0000-4000-8000-0000000000a2', 'RT-INACTIVE', 'Inactive', 'aaaaaaaa-0000-4000-8000-000000000001', false);

insert into public.devices (id, name, section_id, key_hash) values
  ('aaaaaaaa-0000-4000-8000-0000000000d1', 'rt-d1', 'aaaaaaaa-0000-4000-8000-0000000000a1',
   encode(extensions.digest('rt-k1', 'sha256'), 'hex')),
  ('aaaaaaaa-0000-4000-8000-0000000000d2', 'rt-d2', 'aaaaaaaa-0000-4000-8000-0000000000a2',
   encode(extensions.digest('rt-k2', 'sha256'), 'hex'));

insert into public.students (id, student_no, full_name, card_uid) values
  ('aaaaaaaa-0000-4000-8000-0000000000e1', 'RT-1', 'Enrolled Student',    'AABBCC01'),
  ('aaaaaaaa-0000-4000-8000-0000000000e2', 'RT-2', 'Unenrolled Student',  'AABBCC02'),
  ('aaaaaaaa-0000-4000-8000-0000000000e3', 'RT-3', 'View Student',        'AABBCC03');

insert into public.enrollments (section_id, student_id) values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000e1'),
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000e3');

-- ---------------------------------------------------------------------------
-- unknown_card / not_enrolled
-- ---------------------------------------------------------------------------
select is(public.record_tap('FFFFFFF1', 'rt-k1') ->> 'status', 'unknown_card', 'unknown UID -> unknown_card');
select is(
  (select count(*)::int from public.attendance_events
   where card_uid = 'FFFFFFF1' and status = 'unknown_card' and student_id is null),
  1, 'unknown_card event recorded');

select is(public.record_tap('AABBCC02', 'rt-k1') ->> 'status', 'not_enrolled', 'unenrolled student -> not_enrolled');
select is(public.record_tap('AABBCC02', 'rt-k1') ->> 'name', 'Unenrolled Student', 'not_enrolled returns name');

-- ---------------------------------------------------------------------------
-- in -> out -> in toggle, debounce, day boundary
-- (now() is constant inside the transaction: earlier events are backdated)
-- ---------------------------------------------------------------------------
select is(public.record_tap('AABBCC01', 'rt-k1') ->> 'direction', 'in', 'first tap -> in');
select is(public.record_tap('AABBCC01', 'rt-k1') ->> 'status', 'ignored', 'tap within 10 s -> ignored');
select is(
  (select count(*)::int from public.attendance_events
   where student_id = 'aaaaaaaa-0000-4000-8000-0000000000e1'),
  1, 'ignored tap not recorded');

update public.attendance_events set created_at = created_at - interval '20 seconds'
where student_id = 'aaaaaaaa-0000-4000-8000-0000000000e1';
select is(public.record_tap('AABBCC01', 'rt-k1') ->> 'direction', 'out', 'second tap -> out');

update public.attendance_events set created_at = created_at - interval '20 seconds'
where student_id = 'aaaaaaaa-0000-4000-8000-0000000000e1';
select is(public.record_tap('AABBCC01', 'rt-k1') ->> 'direction', 'in', 'third tap -> in');

update public.attendance_events set created_at = created_at - interval '1 day'
where student_id = 'aaaaaaaa-0000-4000-8000-0000000000e1';
select is(public.record_tap('AABBCC01', 'rt-k1') ->> 'direction', 'in', 'open "in" from previous day -> new day starts with in');

-- ---------------------------------------------------------------------------
-- UID normalization
-- ---------------------------------------------------------------------------
update public.attendance_events set created_at = created_at - interval '20 seconds'
where student_id = 'aaaaaaaa-0000-4000-8000-0000000000e1';
select is(public.record_tap(' aabbcc01 ', 'rt-k1') ->> 'direction', 'out', 'lowercase UID matched');
select is(
  (select count(*)::int from public.attendance_events where card_uid <> upper(card_uid)),
  0, 'stored card_uid is upper-case');

-- ---------------------------------------------------------------------------
-- Rejections
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.record_tap('AABBCC01', 'wrong-key') $$,
  '28000'::char(5), 'invalid device key', 'bad device key raises');
select throws_ok($$ select public.record_tap('AABBCC01', null) $$,
  '28000'::char(5), 'invalid device key', 'null device key raises');
select throws_ok($$ select public.record_tap('AABBCC01', 'rt-k2') $$,
  'P0001'::char(5), 'section inactive', 'inactive section rejected');
select throws_ok($$ select public.record_tap('XYZ', 'rt-k1') $$,
  '22023'::char(5), 'invalid uid', 'malformed UID rejected');

-- ---------------------------------------------------------------------------
-- daily_attendance view
-- 2026-03-02 Asia/Manila (UTC+8): in 08:00, out 09:30, in 10:00 (open)
-- 2026-03-02 23:30 UTC = 2026-03-03 07:30 Manila
-- ---------------------------------------------------------------------------
insert into public.attendance_events (section_id, card_uid, student_id, status, direction, created_at) values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'AABBCC03', 'aaaaaaaa-0000-4000-8000-0000000000e3', 'ok', 'in',  '2026-03-02 08:00+08'),
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'AABBCC03', 'aaaaaaaa-0000-4000-8000-0000000000e3', 'ok', 'out', '2026-03-02 09:30+08'),
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'AABBCC03', 'aaaaaaaa-0000-4000-8000-0000000000e3', 'ok', 'in',  '2026-03-02 10:00+08'),
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'AABBCC03', 'aaaaaaaa-0000-4000-8000-0000000000e3', 'ok', 'in',  '2026-03-02 23:30+00');

select results_eq(
  $$ select tap_count, first_in, last_out, minutes_in from public.daily_attendance
     where student_id = 'aaaaaaaa-0000-4000-8000-0000000000e3' and local_date = '2026-03-02' $$,
  $$ values (3, '2026-03-02 08:00+08'::timestamptz, '2026-03-02 09:30+08'::timestamptz, 90) $$,
  'daily summary: taps, first in, last out, minutes in');

select results_eq(
  $$ select local_date, tap_count from public.daily_attendance
     where student_id = 'aaaaaaaa-0000-4000-8000-0000000000e3' and local_date = '2026-03-03' $$,
  $$ values ('2026-03-03'::date, 1) $$,
  '23:30 UTC counted on next Manila day');

select is(
  (select minutes_in from public.daily_attendance
   where student_id = 'aaaaaaaa-0000-4000-8000-0000000000e3' and local_date = '2026-03-03'),
  0, 'open session without out -> 0 minutes');

select * from finish();
rollback;
