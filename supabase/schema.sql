-- Two-Device Kiosk + Operator Queue Schema for Biomarker Collector
-- Safe to re-run in your Supabase SQL Editor.

create table if not exists public.collection_sessions (
  id uuid primary key default gen_random_uuid(),
  subject_code text not null,              -- e.g. SUBJ_1042
  full_name text not null,                 -- Shown on Kiosk queue list
  age int,
  gender text,
  phone text,
  notes text,

  -- Queue State Machine: 'waiting' -> 'in_progress' -> 'completed'
  status text not null default 'waiting',
  current_step text default 'waiting',     -- 'waiting' | 'both_hands' | 'left_hand' | 'right_hand' | 'tongue' | 'voice' | 'uploading' | 'completed'
  assigned_kiosk_id text,

  -- Uploaded File Paths in Supabase Storage ('biomarker-captures' bucket)
  both_hands_path text,
  thumbs_path text,
  left_hand_path text,
  right_hand_path text,
  tongue_path text,
  voice_path text,
  capture_video_path text,

  -- Quality Validation JSON (sharpness, brightness, glare, dBFS)
  quality_report jsonb default '{}'::jsonb,

  created_by text,
  created_at timestamptz default now(),
  completed_at timestamptz
);

-- Upgrade existing table if created before both_hands_path was added
alter table public.collection_sessions
  add column if not exists both_hands_path text,
  add column if not exists thumbs_path text,
  add column if not exists capture_video_path text;

create index if not exists idx_collection_sessions_status
  on public.collection_sessions (status, created_at desc);

-- Enable Realtime so Kiosk Phone sees new clients in < 1 second
do $$
begin
  alter publication supabase_realtime add table public.collection_sessions;
exception
  when duplicate_object then null;
end $$;

-- Enable Row Level Security (adjust policies for production auth as needed)
alter table public.collection_sessions enable row level security;

do $$
begin
  create policy "Allow anon/authenticated access for field collection"
    on public.collection_sessions
    for all
    using (true)
    with check (true);
exception
  when duplicate_object then null;
end $$;

-- ============================================================
-- 10 Pre-Created Operator Accounts (Mandatory ID + 6-Digit PIN)
-- ============================================================
create table if not exists public.operators (
  operator_id text primary key,
  display_name text not null,
  access_pin text not null,
  is_active boolean not null default true,
  created_at timestamptz default now()
);

alter table public.operators enable row level security;

do $$
begin
  create policy "Allow app to verify operator login"
    on public.operators
    for select
    using (true);
exception
  when duplicate_object then null;
end $$;

insert into public.operators (operator_id, display_name, access_pin, is_active)
values
  ('operator_01', 'Operator 01', '482915', true),
  ('operator_02', 'Operator 02', '739204', true),
  ('operator_03', 'Operator 03', '195847', true),
  ('operator_04', 'Operator 04', '604382', true),
  ('operator_05', 'Operator 05', '851479', true),
  ('operator_06', 'Operator 06', '273961', true),
  ('operator_07', 'Operator 07', '940518', true),
  ('operator_08', 'Operator 08', '368152', true),
  ('operator_09', 'Operator 09', '517639', true),
  ('operator_10', 'Operator 10', '824703', true)
on conflict (operator_id) do nothing;
