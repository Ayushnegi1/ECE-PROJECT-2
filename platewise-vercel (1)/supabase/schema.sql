-- supabase/schema.sql
-- PlateWise database schema for Supabase (pure SQL).
-- Run this entire file in the Supabase SQL Editor.

-- ============================================================
-- 1. Extensions
-- ============================================================
create extension if not exists "pgcrypto";

-- ============================================================
-- 2. Tables
-- ============================================================

-- Users: students and admins
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  password_hash text not null,
  full_name text not null,
  email text,
  phone text,
  role text not null check (role in ('student','admin')),
  qr_token text unique,
  is_active boolean not null default true,
  daily_goal_grams integer not null default 100,
  created_at timestamptz not null default now()
);

-- For projects upgrading from a previous schema version:
alter table public.users add column if not exists phone text;

create index if not exists idx_users_role on public.users(role);
create index if not exists idx_users_qr_token on public.users(qr_token);

-- Waste records: every confirmed plate weighing
create table if not exists public.waste_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  grams numeric(10,2) not null check (grams >= 0),
  meal_type text check (meal_type in ('breakfast','lunch','snack','dinner')),
  recorded_at timestamptz not null default now(),
  sensor_id text,
  notes text
);

create index if not exists idx_waste_user_recorded on public.waste_records(user_id, recorded_at desc);
create index if not exists idx_waste_recorded on public.waste_records(recorded_at desc);

-- Meetings: warden <-> student appointments
create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.users(id) on delete cascade,
  admin_id uuid references public.users(id) on delete set null,
  scheduled_at timestamptz not null,
  topic text not null,
  location text default 'Warden Office',
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_meetings_student on public.meetings(student_id, scheduled_at);
create index if not exists idx_meetings_scheduled on public.meetings(scheduled_at);

-- Sensor sessions: links a QR scan to a sensor weighing
create table if not exists public.sensor_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'awaiting_weight'
    check (status in ('awaiting_weight','weighed','confirmed','cancelled','expired')),
  grams numeric(10,2),
  meal_type text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '5 minutes'),
  weighed_at timestamptz,
  confirmed_at timestamptz
);

create index if not exists idx_sessions_user_status on public.sensor_sessions(user_id, status);

-- ============================================================
-- 3. Row Level Security
-- ============================================================
-- The API uses the service-role key, which bypasses RLS.
-- We still enable RLS so anon/public keys cannot read user data.
alter table public.users enable row level security;
alter table public.waste_records enable row level security;
alter table public.meetings enable row level security;
alter table public.sensor_sessions enable row level security;

-- ============================================================
-- 4. Demo seed data
-- ============================================================
-- Demo logins:
--   student / pass123     (role: student)
--   admin   / admin123    (role: admin)
-- Plus 6 extra students for the admin dashboard.
-- Bcrypt hashes pre-computed (cost 10).

insert into public.users (username, password_hash, full_name, email, role, qr_token, daily_goal_grams)
values
  ('admin',   '$2a$10$PouV6UpBH.chUN/jTLvqHejrwB24VAVV8ZzS3rfv6bLZHO.Ukhoru', 'Warden Patel',     'admin@platewise.app',   'admin',   null,             100),
  ('student', '$2a$10$IuoqyKxwhcrmT0gvbXDL2ulOSUBc3RtFH2xjKQBUOdXwBAV.AxT96', 'Aarav Sharma',     'student@platewise.app', 'student', 'PW-DEMO00000001',100),
  ('priya',   '$2a$10$IuoqyKxwhcrmT0gvbXDL2ulOSUBc3RtFH2xjKQBUOdXwBAV.AxT96', 'Priya Reddy',      'priya@platewise.app',   'student', 'PW-DEMO00000002', 90),
  ('rohan',   '$2a$10$IuoqyKxwhcrmT0gvbXDL2ulOSUBc3RtFH2xjKQBUOdXwBAV.AxT96', 'Rohan Mehta',      'rohan@platewise.app',   'student', 'PW-DEMO00000003',120),
  ('ananya',  '$2a$10$IuoqyKxwhcrmT0gvbXDL2ulOSUBc3RtFH2xjKQBUOdXwBAV.AxT96', 'Ananya Iyer',      'ananya@platewise.app',  'student', 'PW-DEMO00000004', 80),
  ('vikram',  '$2a$10$IuoqyKxwhcrmT0gvbXDL2ulOSUBc3RtFH2xjKQBUOdXwBAV.AxT96', 'Vikram Singh',     'vikram@platewise.app',  'student', 'PW-DEMO00000005',110),
  ('isha',    '$2a$10$IuoqyKxwhcrmT0gvbXDL2ulOSUBc3RtFH2xjKQBUOdXwBAV.AxT96', 'Isha Kapoor',      'isha@platewise.app',    'student', 'PW-DEMO00000006', 95),
  ('arjun',   '$2a$10$IuoqyKxwhcrmT0gvbXDL2ulOSUBc3RtFH2xjKQBUOdXwBAV.AxT96', 'Arjun Nair',       'arjun@platewise.app',   'student', 'PW-DEMO00000007',105)
on conflict (username) do nothing;

-- 7 days of waste records for every student, 2-3 meals/day
do $$
declare
  s record;
  d int;
  meal text;
  base numeric;
begin
  for s in select id, daily_goal_grams from public.users where role='student' loop
    for d in 0..6 loop
      foreach meal in array array['breakfast','lunch','dinner'] loop
        -- vary grams around the daily goal divided across meals
        base := (s.daily_goal_grams::numeric / 3.0) * (0.6 + random() * 1.0);
        insert into public.waste_records (user_id, grams, meal_type, recorded_at, sensor_id)
        values (
          s.id,
          round(base::numeric, 2),
          meal,
          (now() - make_interval(days => d) - case meal
             when 'breakfast' then interval '6 hours'
             when 'lunch'     then interval '2 hours'
             else interval '0 hours'
           end),
          'sensor-01'
        );
      end loop;
    end loop;
  end loop;
end $$;

-- A couple of upcoming meetings for the demo student
insert into public.meetings (student_id, admin_id, scheduled_at, topic, location, notes)
select
  s.id, a.id,
  now() + interval '3 days' + interval '14 hours',
  'Weekly food-waste review',
  'Warden Office, Block C',
  'Please bring your tray log.'
from public.users s, public.users a
where s.username = 'student' and a.username = 'admin'
on conflict do nothing;

insert into public.meetings (student_id, admin_id, scheduled_at, topic, location, notes)
select
  s.id, a.id,
  now() + interval '7 days' + interval '11 hours',
  'Goal-setting check-in',
  'Mess Hall',
  null
from public.users s, public.users a
where s.username = 'priya' and a.username = 'admin'
on conflict do nothing;

-- Done.
select 'PlateWise schema ready: ' || count(*)::text || ' users seeded.' as status from public.users;
