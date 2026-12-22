-- CIEL v2.0 — Normalized Multi-User Database Migration (Supabase / PostgreSQL)
-- SAFE MIGRATION: Does NOT drop or alter legacy public.ciel_state or public.ciel_commands!
-- Run this in Supabase SQL Editor when enabling Supabase Auth & multi-table v2 storage.

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Игрок',
  autonomy_mode text not null default 'FULL' check (autonomy_mode in ('FULL', 'BALANCED', 'MANUAL')),
  voice_lang text not null default 'ru-RU' check (voice_lang in ('ru-RU', 'uz-UZ', 'en-US')),
  daily_study_minutes integer not null default 180 check (daily_study_minutes between 15 and 960),
  preferred_methods text default '',
  active_projects jsonb not null default '[]'::jsonb,
  total_xp integer not null default 0 check (total_xp >= 0),
  streak_days integer not null default 0 check (streak_days >= 0),
  last_active_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. User Goals (editable & measurable)
create table if not exists public.user_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  domain_id text not null default 'academic',
  priority text not null default 'main' check (priority in ('main', 'secondary')),
  target_value text default '',
  current_value text default '',
  progress_pct integer not null default 0 check (progress_pct between 0 and 100),
  deadline date,
  status text not null default 'active' check (status in ('active', 'completed', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Skills (9 development domains)
create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  skill_code text not null,
  domain_id text not null,
  name text not null,
  level integer not null default 1 check (level >= 1),
  progress_pct numeric(5,2) not null default 0 check (progress_pct between 0 and 100),
  unlocked boolean not null default true,
  unlock_requirement text default '',
  updated_at timestamptz not null default now(),
  unique (user_id, skill_code)
);

-- 4. Skill Assessments (evidence & historical scores)
create table if not exists public.skill_assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  skill_code text not null,
  score numeric(6,2) not null,
  max_score numeric(6,2) not null default 100,
  source text not null default 'self_report' check (source in ('self_report', 'ai_evaluated', 'official_test')),
  notes text default '',
  recorded_at timestamptz not null default now()
);

-- 5. Missions
create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null,
  title text not null,
  description text default '',
  domain_id text not null,
  skill_code text,
  difficulty text not null default 'B' check (difficulty in ('E', 'D', 'C', 'B', 'A', 'S')),
  priority text not null default 'medium' check (priority in ('critical', 'high', 'medium', 'low')),
  estimated_minutes integer not null default 30,
  xp_reward integer not null default 40 check (xp_reward >= 0),
  success_criteria text default '',
  evidence_required text default '',
  reason text default '',
  status text not null default 'approved' check (status in ('proposed', 'approved', 'in_progress', 'completed', 'postponed', 'rejected')),
  origin text not null default 'ai' check (origin in ('ai', 'user', 'engine')),
  due_date date,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, client_id)
);

-- 6. Mission Evidence Submissions
create table if not exists public.mission_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  evidence_type text not null default 'reflection' check (evidence_type in ('answer', 'exercise', 'reflection', 'assessment', 'project', 'self_confirm')),
  evidence_text text not null,
  evaluation_status text not null default 'self_reported' check (evaluation_status in ('self_reported', 'verified', 'needs_revision')),
  ai_feedback text default '',
  score_awarded numeric(5,2),
  submitted_at timestamptz not null default now()
);

-- 7. Traceable XP Transactions (prevents duplicate rewards)
create table if not exists public.xp_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  amount integer not null,
  source text not null,
  reason text not null,
  mission_client_id text,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

-- 8. Conversations (temporary context separate from long-term memory)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Основная сессия',
  ai_function text not null default 'planner',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9. Conversation Messages
create table if not exists public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  provider text default 'local',
  ai_function text default 'planner',
  created_at timestamptz not null default now()
);

-- 10. Structured Long-Term Memories
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('profile', 'goal', 'academic', 'ability', 'assessment', 'mission', 'conversation', 'preference', 'milestone', 'project')),
  content text not null,
  importance integer not null default 3 check (importance between 1 and 5),
  is_outdated boolean not null default false,
  source text not null default 'user' check (source in ('user', 'ai_extracted', 'migrated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 11. Adaptive Daily Plans
create table if not exists public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_date date not null default current_date,
  priority_focus text default '',
  planned_minutes integer not null default 0,
  actual_minutes integer not null default 0,
  items jsonb not null default '[]'::jsonb,
  ai_summary text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, plan_date)
);

-- 12. Progress Events (analytics ledger)
create table if not exists public.progress_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  domain_id text,
  value_num numeric(10,2),
  meta jsonb not null default '{}'::jsonb,
  recorded_at timestamptz not null default now()
);

-- Helpful Indexes
create index if not exists idx_missions_user_status on public.missions (user_id, status);
create index if not exists idx_xp_user_created on public.xp_transactions (user_id, created_at desc);
create index if not exists idx_memories_user_cat on public.memories (user_id, category, is_outdated);
create index if not exists idx_messages_conv_created on public.conversation_messages (conversation_id, created_at);
create index if not exists idx_progress_user_time on public.progress_events (user_id, recorded_at desc);

-- Enable Row Level Security on ALL v2 tables
alter table public.profiles enable row level security;
alter table public.user_goals enable row level security;
alter table public.skills enable row level security;
alter table public.skill_assessments enable row level security;
alter table public.missions enable row level security;
alter table public.mission_submissions enable row level security;
alter table public.xp_transactions enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_messages enable row level security;
alter table public.memories enable row level security;
alter table public.daily_plans enable row level security;
alter table public.progress_events enable row level security;

-- Owner-only RLS policies
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'user_goals','skills','skill_assessments','missions',
    'mission_submissions','xp_transactions','conversations',
    'conversation_messages','memories','daily_plans','progress_events'
  ] loop
    execute format('drop policy if exists %I_owner_all on public.%I', tbl, tbl);
    execute format(
      'create policy %I_owner_all on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      tbl, tbl
    );
  end loop;
end $$;

drop policy if exists profiles_owner_all on public.profiles;
create policy profiles_owner_all on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);
