-- ============================================================================
-- WIRD (وِرد) — Supabase PostgreSQL Schema & Row-Level Security Policies
-- Prepared for future Supabase Authentication & Multi-Device Cloud Sync
-- Mirrors src/types/models.ts 1-to-1
-- ============================================================================

create table if not exists public.wird_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  daily_goal_minutes integer not null default 30 check (daily_goal_minutes between 5 and 240),
  onboarding_completed boolean not null default false,
  preferred_reciter_id text not null default 'husary',
  playback_speed numeric(3,2) not null default 1.00,
  theme text not null default 'light',
  reminder_enabled boolean not null default false,
  reminder_time text not null default '06:30',
  quran_font_size text not null default 'large',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memorized_passages (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  surah_number smallint not null check (surah_number between 1 and 114),
  start_verse smallint not null check (start_verse >= 1),
  end_verse smallint not null check (end_verse >= start_verse),
  memorization_status text not null check (memorization_status in ('not_memorized', 'memorizing', 'memorized', 'needs_revision')),
  confidence_level smallint not null default 3 check (confidence_level between 1 and 5),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.flashcards (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  surah_number smallint not null check (surah_number between 1 and 114),
  verse_number smallint not null check (verse_number >= 1),
  end_verse_number smallint,
  compare_surah_number smallint,
  compare_verse_number smallint,
  card_type text not null check (card_type in ('verse_beginning', 'continue_verse', 'next_verse', 'random_recall', 'similar_verses', 'full_passage')),
  difficulty smallint not null default 3 check (difficulty between 1 and 5),
  ease_factor numeric(4,2) not null default 2.20,
  interval_days integer not null default 0,
  streak integer not null default 0,
  next_review_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  review_count integer not null default 0,
  mistake_count integer not null default 0,
  personal_note text
);

create table if not exists public.review_sessions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_date date not null,
  started_at timestamptz not null,
  completed_at timestamptz,
  duration_minutes integer not null default 0,
  target_minutes integer not null default 30,
  cards_reviewed integer not null default 0,
  correct_responses integer not null default 0,
  difficult_responses integer not null default 0,
  missed_responses integer not null default 0,
  recitation_completed boolean not null default false,
  surahs_touched smallint[] not null default '{}'
);

create table if not exists public.error_notes (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  surah_number smallint not null check (surah_number between 1 and 114),
  verse_number smallint not null check (verse_number >= 1),
  compare_surah_number smallint,
  compare_verse_number smallint,
  category text not null check (category in ('frequently_forgotten', 'confusing_beginning', 'similar_verses', 'personal_note')),
  note text not null,
  mistake_count integer not null default 1,
  resolved boolean not null default false,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bookmarks (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  surah_number smallint not null check (surah_number between 1 and 114),
  verse_number smallint not null check (verse_number >= 1),
  label text,
  created_at timestamptz not null default now()
);

create table if not exists public.study_plans (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  goal text not null check (goal in ('memorize', 'review')),
  scope_type text not null check (scope_type in ('full_quran', 'juz', 'juz_range', 'surah', 'page_range')),
  plan_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable Row-Level Security on every user table
alter table public.wird_profiles enable row level security;
alter table public.memorized_passages enable row level security;
alter table public.flashcards enable row level security;
alter table public.review_sessions enable row level security;
alter table public.error_notes enable row level security;
alter table public.bookmarks enable row level security;
alter table public.study_plans enable row level security;

-- Owner-only policies
create policy "Users manage own profile" on public.wird_profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "Users manage own passages" on public.memorized_passages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own flashcards" on public.flashcards
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own sessions" on public.review_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own error notes" on public.error_notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own bookmarks" on public.bookmarks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own study plans" on public.study_plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
