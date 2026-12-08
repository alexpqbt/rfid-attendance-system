-- Local development seed (applied by `supabase db reset`). Not for production.
-- Users: admin@local.test / teacher@local.test, password "password".
-- Device key: dev-device-key.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111',
   'authenticated', 'authenticated', 'admin@local.test',
   extensions.crypt('password', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Local Admin"}', now(), now(),
   '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-4222-8222-222222222222',
   'authenticated', 'authenticated', 'teacher@local.test',
   extensions.crypt('password', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Local Teacher"}', now(), now(),
   '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
   '{"sub":"11111111-1111-4111-8111-111111111111","email":"admin@local.test","email_verified":true}',
   'email', now(), now(), now()),
  (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222',
   '{"sub":"22222222-2222-4222-8222-222222222222","email":"teacher@local.test","email_verified":true}',
   'email', now(), now(), now());

-- profiles rows are created by the on_auth_user_created trigger
update public.profiles set role = 'admin' where id = '11111111-1111-4111-8111-111111111111';

insert into public.sections (id, code, name, term, teacher_id) values
  ('33333333-3333-4333-8333-333333333333', 'CS101-A', 'Intro to Computing', '2026-2027 S1',
   '22222222-2222-4222-8222-222222222222');

insert into public.devices (id, name, section_id, key_hash) values
  ('44444444-4444-4444-8444-444444444444', 'Room 101 reader', '33333333-3333-4333-8333-333333333333',
   encode(extensions.digest('dev-device-key', 'sha256'), 'hex'));

insert into public.students (id, student_no, full_name, card_uid) values
  ('55555555-5555-4555-8555-555555555501', '2026-0001', 'Ana Santos',     'A1B2C3D4'),
  ('55555555-5555-4555-8555-555555555502', '2026-0002', 'Ben Cruz',       'DEADBEEF'),
  ('55555555-5555-4555-8555-555555555503', '2026-0003', 'Carla Reyes',    '0A0B0C0D');

-- Carla Reyes (0A0B0C0D) is intentionally not enrolled
insert into public.enrollments (section_id, student_id) values
  ('33333333-3333-4333-8333-333333333333', '55555555-5555-4555-8555-555555555501'),
  ('33333333-3333-4333-8333-333333333333', '55555555-5555-4555-8555-555555555502');
