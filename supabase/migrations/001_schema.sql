-- PolarSpeak Database Schema
-- Run this in your Supabase SQL Editor

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Users table (extends Supabase Auth)
create table if not exists public.ps_users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null check (role in ('student', 'admin')) default 'student',
  full_name text not null default '',
  created_at timestamptz not null default now()
);

-- Words table
create table if not exists public.ps_words (
  id uuid primary key default uuid_generate_v4(),
  word text not null,
  phonetics text default '',
  part_of_speech text check (part_of_speech in ('noun', 'verb', 'adjective', 'adverb', 'phrase')) default 'noun',
  definition_simple text default '',
  context_sentence text default '',
  spoken_prompt text default '',
  mc_correct text default '',
  mc_wrong_1 text default '',
  mc_wrong_2 text default '',
  topic_tag text check (topic_tag in ('conference', 'science', 'travel', 'social', 'hotel', 'japan')) default 'conference',
  audio_url text,
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Word cards (student SRS state)
create table if not exists public.ps_word_cards (
  id uuid primary key default uuid_generate_v4(),
  student_id uuid not null references public.ps_users(id) on delete cascade,
  word_id uuid not null references public.ps_words(id) on delete cascade,
  status text not null check (status in ('new', 'learning', 'reviewing', 'learned', 'lapsed')) default 'new',
  interval_days integer not null default 0,
  ease_factor float not null default 2.5,
  repetitions integer not null default 0,
  next_review_date date,
  last_reviewed_at timestamptz,
  first_seen_at timestamptz,
  unique(student_id, word_id)
);

-- Sessions table
create table if not exists public.ps_sessions (
  id uuid primary key default uuid_generate_v4(),
  student_id uuid not null references public.ps_users(id) on delete cascade,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  new_words_count integer not null default 0,
  review_words_count integer not null default 0,
  completed boolean not null default false
);

-- Attempts table
create table if not exists public.ps_attempts (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references public.ps_sessions(id) on delete cascade,
  word_id uuid not null references public.ps_words(id) on delete cascade,
  student_id uuid not null references public.ps_users(id) on delete cascade,
  stage integer not null check (stage between 1 and 5),
  attempt_type text not null check (attempt_type in ('new', 'review')) default 'new',
  mc_answer text,
  mc_correct boolean,
  say_rating integer check (say_rating in (1, 3, 5)),
  use_rating integer check (use_rating in (1, 3, 5)),
  recording_url text,
  created_at timestamptz not null default now()
);

-- Streaks table
create table if not exists public.ps_streaks (
  id uuid primary key default uuid_generate_v4(),
  student_id uuid not null references public.ps_users(id) on delete cascade unique,
  current_streak integer not null default 0,
  longest_streak integer not null default 0,
  last_session_date date
);

-- Indexes
create index if not exists idx_ps_word_cards_student on public.ps_word_cards(student_id);
create index if not exists idx_ps_word_cards_review on public.ps_word_cards(student_id, next_review_date);
create index if not exists idx_ps_sessions_student on public.ps_sessions(student_id);
create index if not exists idx_ps_attempts_session on public.ps_attempts(session_id);
create index if not exists idx_ps_attempts_student on public.ps_attempts(student_id);
create index if not exists idx_ps_words_sort on public.ps_words(sort_order);
create index if not exists idx_ps_words_active on public.ps_words(is_active);

-- Row Level Security
alter table public.ps_users enable row level security;
alter table public.ps_words enable row level security;
alter table public.ps_word_cards enable row level security;
alter table public.ps_sessions enable row level security;
alter table public.ps_attempts enable row level security;
alter table public.ps_streaks enable row level security;

-- Users: can read own profile, admin can read all
create policy "Users can read own profile" on public.ps_users
  for select using (auth.uid() = id);
create policy "Admin can read all users" on public.ps_users
  for select using (
    exists (select 1 from public.ps_users where id = auth.uid() and role = 'admin')
  );

-- Words: everyone can read active words, admin can do everything
create policy "Anyone can read words" on public.ps_words
  for select using (true);
create policy "Admin can insert words" on public.ps_words
  for insert with check (
    exists (select 1 from public.ps_users where id = auth.uid() and role = 'admin')
  );
create policy "Admin can update words" on public.ps_words
  for update using (
    exists (select 1 from public.ps_users where id = auth.uid() and role = 'admin')
  );
create policy "Admin can delete words" on public.ps_words
  for delete using (
    exists (select 1 from public.ps_users where id = auth.uid() and role = 'admin')
  );

-- Word cards: student can read/write own, admin can read all
create policy "Student can read own word_cards" on public.ps_word_cards
  for select using (auth.uid() = student_id);
create policy "Student can insert own word_cards" on public.ps_word_cards
  for insert with check (auth.uid() = student_id);
create policy "Student can update own word_cards" on public.ps_word_cards
  for update using (auth.uid() = student_id);
create policy "Admin can read all word_cards" on public.ps_word_cards
  for select using (
    exists (select 1 from public.ps_users where id = auth.uid() and role = 'admin')
  );

-- Sessions: student can manage own, admin can read all
create policy "Student can read own sessions" on public.ps_sessions
  for select using (auth.uid() = student_id);
create policy "Student can insert own sessions" on public.ps_sessions
  for insert with check (auth.uid() = student_id);
create policy "Student can update own sessions" on public.ps_sessions
  for update using (auth.uid() = student_id);
create policy "Admin can read all sessions" on public.ps_sessions
  for select using (
    exists (select 1 from public.ps_users where id = auth.uid() and role = 'admin')
  );

-- Attempts: student can manage own, admin can read all
create policy "Student can read own attempts" on public.ps_attempts
  for select using (auth.uid() = student_id);
create policy "Student can insert own attempts" on public.ps_attempts
  for insert with check (auth.uid() = student_id);
create policy "Admin can read all attempts" on public.ps_attempts
  for select using (
    exists (select 1 from public.ps_users where id = auth.uid() and role = 'admin')
  );

-- Streaks: student can manage own, admin can read all
create policy "Student can read own streaks" on public.ps_streaks
  for select using (auth.uid() = student_id);
create policy "Student can insert own streaks" on public.ps_streaks
  for insert with check (auth.uid() = student_id);
create policy "Student can update own streaks" on public.ps_streaks
  for update using (auth.uid() = student_id);
create policy "Admin can read all streaks" on public.ps_streaks
  for select using (
    exists (select 1 from public.ps_users where id = auth.uid() and role = 'admin')
  );

-- Updated_at trigger for words
create or replace function update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_ps_words_updated_at
  before update on public.ps_words
  for each row execute function update_updated_at_column();

-- Auto-create user profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.ps_users (id, email, role, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'role', 'student'),
    coalesce(new.raw_user_meta_data->>'full_name', '')
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Create storage bucket for recordings
insert into storage.buckets (id, name, public)
values ('ps_recordings', 'ps_recordings', true)
on conflict (id) do nothing;

-- Storage policy: authenticated users can upload
create policy "Authenticated users can upload recordings" on storage.objects
  for insert with check (bucket_id = 'ps_recordings' and auth.role() = 'authenticated');

create policy "Anyone can read recordings" on storage.objects
  for select using (bucket_id = 'ps_recordings');
