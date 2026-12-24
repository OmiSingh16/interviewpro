create extension if not exists pg_trgm with schema extensions;

create type public.experience_level as enum ('fresher','junior','mid','senior');
create type public.interview_type as enum ('technical','hr','behavioral','mixed');
create type public.difficulty_level as enum ('easy','medium','hard');
create type public.interview_status as enum
  ('generating','ready','in_progress','paused','processing','completed',
   'no_answers','generation_failed','evaluation_failed');
create type public.question_category as enum ('technical','conceptual','scenario','behavioral','hr');
create type public.response_status as enum ('asked','answered','skipped');
create type public.session_status as enum ('created','active','ending','finalized','failed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (char_length(full_name) between 1 and 100),
  target_role text check (char_length(target_role) between 2 and 60),
  experience_level public.experience_level,
  skills text[] not null default '{}' check (cardinality(skills) <= 20),
  preferred_type public.interview_type,
  voice_consent_at timestamptz,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  retake_of uuid references public.interviews(id) on delete set null,
  role text not null check (char_length(role) between 2 and 60),
  experience_level public.experience_level not null,
  interview_type public.interview_type not null,
  difficulty public.difficulty_level not null,
  duration_minutes smallint not null check (duration_minutes in (10,15,20,30)),
  question_count smallint not null check (question_count between 3 and 10),
  skills text[] not null default '{}' check (cardinality(skills) <= 10),
  status public.interview_status not null default 'generating',
  seconds_used integer not null default 0 check (seconds_used >= 0),
  failure_code text,
  processing_lease_until timestamptz,
  processing_attempts smallint not null default 0,
  user_rating smallint check (user_rating in (-1,1)),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint question_count_fits check (question_count <= duration_minutes / 2),
  unique (id, user_id)
);
create index interviews_user_created_idx on public.interviews (user_id, created_at desc, id desc);
create index interviews_user_status_idx on public.interviews (user_id, status);
create index interviews_stuck_idx on public.interviews (updated_at) where status = 'processing';
create index interviews_retake_idx on public.interviews (retake_of) where retake_of is not null;

create table public.interview_questions (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null,
  user_id uuid not null,
  parent_question_id uuid references public.interview_questions(id) on delete cascade,
  position smallint not null check (position between 1 and 10),
  category public.question_category not null,
  skill text not null check (char_length(skill) between 1 and 40),
  text text not null check (char_length(text) between 10 and 600),
  expected_points text[] not null default '{}',
  follow_up_hints text[] not null default '{}',
  asked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (interview_id, user_id) references public.interviews (id, user_id) on delete cascade,
  unique (id, interview_id)
);
create unique index questions_main_position_uq
  on public.interview_questions (interview_id, position) where parent_question_id is null;
create unique index questions_one_follow_up_uq
  on public.interview_questions (parent_question_id) where parent_question_id is not null;
create index questions_interview_idx on public.interview_questions (interview_id, position);
create index questions_user_idx on public.interview_questions (user_id, created_at desc);

create table public.interview_sessions (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null,
  user_id uuid not null,
  vapi_call_id text unique,
  status public.session_status not null default 'created',
  end_intent text check (end_intent in ('pause','finish')),
  current_question_id uuid references public.interview_questions(id) on delete set null,
  max_seconds integer not null check (max_seconds > 0),
  duration_seconds integer check (duration_seconds >= 0),
  ended_reason text,
  transcript jsonb not null default '[]' check (jsonb_typeof(transcript) = 'array'),
  last_tool_call_id text,
  last_tool_result jsonb,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (interview_id, user_id) references public.interviews (id, user_id) on delete cascade
);
create unique index sessions_one_live_per_user_uq
  on public.interview_sessions (user_id) where status in ('created','active','ending');
create index sessions_interview_idx on public.interview_sessions (interview_id, created_at);

create table public.interview_responses (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null,
  user_id uuid not null,
  question_id uuid not null unique,
  status public.response_status not null default 'asked',
  answer_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (interview_id, user_id) references public.interviews (id, user_id) on delete cascade,
  foreign key (question_id, interview_id)
    references public.interview_questions (id, interview_id) on delete cascade
);
create index responses_interview_idx on public.interview_responses (interview_id);

create table public.response_evaluations (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null,
  user_id uuid not null,
  question_id uuid not null unique,
  technical_accuracy smallint check (technical_accuracy between 0 and 5),
  conceptual_understanding smallint check (conceptual_understanding between 0 and 5),
  communication_clarity smallint check (communication_clarity between 0 and 5),
  problem_solving smallint check (problem_solving between 0 and 5),
  relevance smallint check (relevance between 0 and 5),
  score smallint not null check (score between 0 and 100),
  what_was_good jsonb not null default '[]',
  what_was_missing jsonb not null default '[]',
  evidence jsonb not null default '[]',
  ideal_answer text not null,
  created_at timestamptz not null default now(),
  foreign key (interview_id, user_id) references public.interviews (id, user_id) on delete cascade,
  foreign key (question_id, interview_id)
    references public.interview_questions (id, interview_id) on delete cascade
);
create index evaluations_interview_idx on public.response_evaluations (interview_id);
create index evaluations_user_idx on public.response_evaluations (user_id);

create table public.interview_feedback (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null unique,
  user_id uuid not null,
  overall_score smallint not null check (overall_score between 0 and 100),
  is_partial boolean not null default false,
  dimension_scores jsonb not null,
  summary text not null,
  strengths jsonb not null default '[]',
  improvements jsonb not null default '[]',
  recommendations jsonb not null default '[]',
  model text not null,
  prompt_version text not null,
  created_at timestamptz not null default now(),
  foreign key (interview_id, user_id) references public.interviews (id, user_id) on delete cascade
);
create index feedback_user_created_idx on public.interview_feedback (user_id, created_at desc);

create table public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  interview_id uuid references public.interviews(id) on delete set null,
  kind text not null check (kind in ('interview_created','voice_seconds','evaluation_retry')),
  amount integer not null default 1 check (amount >= 0),
  created_at timestamptz not null default now()
);
create index usage_user_kind_idx on public.usage_events (user_id, kind, created_at desc);

create view public.skill_performance with (security_invoker = true) as
select e.user_id, lower(q.skill) as skill,
       round(avg(e.score))::int as average_score,
       count(*)::int as answers
from public.response_evaluations e
join public.interview_questions q on q.id = e.question_id
group by e.user_id, lower(q.skill);