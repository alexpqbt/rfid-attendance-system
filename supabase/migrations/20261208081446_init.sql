-- RFID class-section attendance: schema, functions, RLS, realtime.

create extension if not exists pgcrypto with schema extensions;

-- Internal helpers live in a schema that is not exposed by the Data API.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- School timezone (single source of truth for "local day")
-- ---------------------------------------------------------------------------
create function private.school_tz()
returns text
language sql
immutable
set search_path = ''
as $$ select 'Asia/Manila'::text $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null default '',
  role       text not null default 'teacher' check (role in ('admin', 'teacher')),
  created_at timestamptz not null default now()
);

create table public.students (
  id         uuid primary key default gen_random_uuid(),
  student_no text not null unique,
  full_name  text not null,
  card_uid   text unique check (card_uid ~ '^[0-9A-F]{8}$'),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.sections (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null,
  term       text not null default '',
  teacher_id uuid references public.profiles (id) on delete set null,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create index sections_teacher_id_idx on public.sections (teacher_id);

create table public.enrollments (
  section_id uuid not null references public.sections (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (section_id, student_id)
);
create index enrollments_student_id_idx on public.enrollments (student_id);

create table public.devices (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  section_id uuid not null references public.sections (id) on delete restrict,
  key_hash   text not null unique,
  created_at timestamptz not null default now()
);
create index devices_section_id_idx on public.devices (section_id);

create table public.attendance_events (
  id         bigint generated always as identity primary key,
  device_id  uuid references public.devices (id) on delete set null,
  section_id uuid not null references public.sections (id) on delete restrict,
  card_uid   text not null,
  student_id uuid references public.students (id) on delete set null,
  status     text not null check (status in ('ok', 'unknown_card', 'not_enrolled')),
  direction  text check (direction in ('in', 'out')),
  created_at timestamptz not null default now(),
  check ((status = 'ok') = (direction is not null))
);
create index attendance_events_section_created_idx
  on public.attendance_events (section_id, created_at desc);
create index attendance_events_student_section_created_idx
  on public.attendance_events (student_id, section_id, created_at desc);
create index attendance_events_device_id_idx on public.attendance_events (device_id);

-- ---------------------------------------------------------------------------
-- New auth user -> profile (always 'teacher'; role is changed by an admin)
-- ---------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER: bypass RLS, no recursion)
-- ---------------------------------------------------------------------------
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create function private.is_section_teacher(p_section_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sections
    where id = p_section_id and teacher_id = (select auth.uid())
  );
$$;

create function private.teaches_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.sections s on s.id = e.section_id
    where e.student_id = p_student_id and s.teacher_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Daily attendance view (RLS of the caller applies)
-- ---------------------------------------------------------------------------
create view public.daily_attendance
with (security_invoker = true)
as
with e as (
  select
    section_id,
    student_id,
    direction,
    created_at,
    (created_at at time zone private.school_tz())::date as local_date
  from public.attendance_events
  where status = 'ok' and student_id is not null
),
p as (
  select
    e.*,
    lead(created_at) over w as next_at,
    lead(direction)  over w as next_direction
  from e
  window w as (partition by section_id, student_id, local_date order by created_at)
)
select
  section_id,
  student_id,
  local_date,
  min(created_at) filter (where direction = 'in')  as first_in,
  max(created_at) filter (where direction = 'out') as last_out,
  count(*)::int                                    as tap_count,
  coalesce(
    floor(sum(extract(epoch from next_at - created_at))
          filter (where direction = 'in' and next_direction = 'out') / 60),
    0)::int                                        as minutes_in
from p
group by section_id, student_id, local_date;

-- ---------------------------------------------------------------------------
-- record_tap: called by reader devices with the publishable key (role anon)
-- ---------------------------------------------------------------------------
create function public.record_tap(p_uid text, p_device_key text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device  public.devices%rowtype;
  v_section public.sections%rowtype;
  v_student public.students%rowtype;
  v_last    public.attendance_events%rowtype;
  v_uid     text;
  v_tz      constant text := private.school_tz();
  v_dir     text;
begin
  -- 1. device
  select * into v_device
  from public.devices
  where key_hash = encode(extensions.digest(coalesce(p_device_key, ''), 'sha256'), 'hex');
  if not found then
    raise exception 'invalid device key' using errcode = '28000';
  end if;

  select * into v_section from public.sections where id = v_device.section_id;
  if not found or not v_section.active then
    raise exception 'section inactive' using errcode = 'P0001';
  end if;

  -- 2. uid
  v_uid := upper(btrim(coalesce(p_uid, '')));
  if v_uid !~ '^[0-9A-F]{8}$' then
    raise exception 'invalid uid' using errcode = '22023';
  end if;

  -- 3. student
  select * into v_student from public.students where card_uid = v_uid and active;
  if not found then
    insert into public.attendance_events (device_id, section_id, card_uid, status)
    values (v_device.id, v_section.id, v_uid, 'unknown_card');
    return json_build_object('status', 'unknown_card', 'uid', v_uid, 'section', v_section.code);
  end if;

  -- 4. enrollment
  if not exists (
    select 1 from public.enrollments
    where section_id = v_section.id and student_id = v_student.id
  ) then
    insert into public.attendance_events (device_id, section_id, card_uid, student_id, status)
    values (v_device.id, v_section.id, v_uid, v_student.id, 'not_enrolled');
    return json_build_object('status', 'not_enrolled', 'name', v_student.full_name, 'section', v_section.code);
  end if;

  -- serialize concurrent taps for the same student + section
  perform pg_advisory_xact_lock(hashtextextended(v_student.id::text || v_section.id::text, 0));

  select * into v_last
  from public.attendance_events
  where student_id = v_student.id and section_id = v_section.id and status = 'ok'
  order by created_at desc, id desc
  limit 1;

  -- 5. debounce
  if found and v_last.created_at > now() - interval '10 seconds' then
    return json_build_object('status', 'ignored', 'name', v_student.full_name, 'section', v_section.code);
  end if;

  -- 6. toggle within the local day
  if found
     and v_last.direction = 'in'
     and (v_last.created_at at time zone v_tz)::date = (now() at time zone v_tz)::date then
    v_dir := 'out';
  else
    v_dir := 'in';
  end if;

  insert into public.attendance_events (device_id, section_id, card_uid, student_id, status, direction)
  values (v_device.id, v_section.id, v_uid, v_student.id, 'ok', v_dir);

  return json_build_object('status', 'ok', 'direction', v_dir, 'name', v_student.full_name, 'section', v_section.code);
end;
$$;

-- ---------------------------------------------------------------------------
-- create_device: admin only; returns the plaintext key once
-- ---------------------------------------------------------------------------
create function public.create_device(p_name text, p_section_id uuid)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_id  uuid;
begin
  if not private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  v_key := encode(extensions.gen_random_bytes(24), 'hex');

  insert into public.devices (name, section_id, key_hash)
  values (p_name, p_section_id, encode(extensions.digest(v_key, 'sha256'), 'hex'))
  returning id into v_id;

  return json_build_object('id', v_id, 'device_key', v_key);
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
-- anon: no table access; only record_tap
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.create_device(text, uuid)     from public, anon;
revoke all on function public.record_tap(text, text)        from public;

-- policies and the security_invoker view run as the caller: authenticated needs EXECUTE
grant execute on function private.school_tz()                to authenticated;
grant execute on function private.is_admin()                 to authenticated;
grant execute on function private.is_section_teacher(uuid)   to authenticated;
grant execute on function private.teaches_student(uuid)      to authenticated;
grant execute on function public.create_device(text, uuid) to authenticated;
grant execute on function public.record_tap(text, text)    to anon, authenticated;

-- authenticated: table privileges; RLS decides rows
grant select, insert, update, delete
  on public.profiles, public.students, public.sections, public.enrollments, public.attendance_events
  to authenticated;
grant usage, select on sequence public.attendance_events_id_seq to authenticated;
grant select on public.daily_attendance to authenticated;

-- service_role (server-side tools only; bypasses RLS). Not auto-granted when Data API auto-expose is off.
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on function public.record_tap(text, text), public.create_device(text, uuid) to service_role;

-- devices: key_hash never readable or writable by clients; insert only via create_device
revoke all on public.devices from authenticated;
grant select (id, name, section_id, created_at) on public.devices to authenticated;
grant update (name, section_id)                 on public.devices to authenticated;
grant delete                                    on public.devices to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.students          enable row level security;
alter table public.sections          enable row level security;
alter table public.enrollments       enable row level security;
alter table public.devices           enable row level security;
alter table public.attendance_events enable row level security;

-- One permissive policy per table/role/action (avoids lint 0006_multiple_permissive_policies).
-- SELECT: admin sees all; teacher sees own scope. Writes: admin only.

create policy select_scoped on public.profiles
  for select to authenticated
  using ((select private.is_admin()) or id = (select auth.uid()));

create policy select_scoped on public.sections
  for select to authenticated
  using ((select private.is_admin()) or teacher_id = (select auth.uid()));

create policy select_scoped on public.enrollments
  for select to authenticated
  using ((select private.is_admin()) or private.is_section_teacher(section_id));

create policy select_scoped on public.attendance_events
  for select to authenticated
  using ((select private.is_admin()) or private.is_section_teacher(section_id));

create policy select_scoped on public.students
  for select to authenticated
  using ((select private.is_admin()) or private.teaches_student(id));

create policy admin_all on public.devices
  for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'sections', 'enrollments', 'attendance_events', 'students'] loop
    execute format(
      'create policy admin_insert on public.%I for insert to authenticated with check ((select private.is_admin()))', t);
    execute format(
      'create policy admin_update on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
    execute format(
      'create policy admin_delete on public.%I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.attendance_events;
