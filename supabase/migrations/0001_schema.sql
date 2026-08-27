-- =============================================================================
-- DevMarket — 0001 schema
-- Core types, tables, indexes and triggers.
-- Target: PostgreSQL 15+ / Supabase.
-- =============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('client', 'developer', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  -- draft/open: pre-hire.  pending..completed: the workspace lifecycle.
  create type public.project_status as enum (
    'draft', 'open', 'pending', 'in_progress', 'submitted', 'revision', 'completed', 'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.proposal_status as enum ('pending', 'accepted', 'rejected', 'withdrawn');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.milestone_status as enum ('pending', 'in_progress', 'submitted', 'approved');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_status as enum ('todo', 'in_progress', 'done');
exception when duplicate_object then null; end $$;

do $$ begin
  -- No real payments in the MVP: these values only describe the future flow.
  create type public.payment_status as enum ('unpaid', 'pending', 'escrow', 'released', 'refunded');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_status as enum ('open', 'reviewing', 'resolved', 'dismissed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.experience_level as enum ('junior', 'middle', 'senior');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.project_type as enum ('fixed', 'hourly');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- Shared helpers
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- app_settings — platform-wide tunables (commission, moderation thresholds)
-- ----------------------------------------------------------------------------
create table if not exists public.app_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_at  timestamptz not null default now()
);

insert into public.app_settings (key, value, description) values
  ('platform_fee_percentage', '10'::jsonb, 'Commission taken by the platform from each deal, in percent.'),
  ('violation_warn_threshold', '2'::jsonb, 'Violations after which the user receives a formal warning.'),
  ('violation_report_threshold', '3'::jsonb, 'Violations after which an automatic report is filed for admins.'),
  ('violation_block_threshold', '5'::jsonb, 'Violations after which the user is blocked automatically.')
on conflict (key) do nothing;

create or replace function public.setting_int(p_key text, p_default int)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select (value #>> '{}')::int from public.app_settings where key = p_key), p_default);
$$;

-- ----------------------------------------------------------------------------
-- profiles — one row per auth.users row
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  role               public.user_role not null default 'client',
  email              text,
  full_name          text not null default '',
  avatar_url         text,
  headline           text,
  bio                text,
  country            text,
  city               text,
  timezone           text,
  -- developer specific
  skills             text[] not null default '{}',
  hourly_rate        numeric(10, 2),
  experience_level   public.experience_level,
  portfolio_url      text,
  github_url         text,
  website_url        text,
  languages          text[] not null default '{}',
  available          boolean not null default true,
  -- reputation (maintained by triggers / RPCs)
  rating             numeric(3, 2) not null default 0,
  reviews_count      integer not null default 0,
  completed_projects integer not null default 0,
  total_earned       numeric(12, 2) not null default 0,
  -- moderation
  violation_count    integer not null default 0,
  is_blocked         boolean not null default false,
  blocked_reason     text,
  blocked_at         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint profiles_rating_range check (rating >= 0 and rating <= 5),
  constraint profiles_hourly_rate_positive check (hourly_rate is null or hourly_rate >= 0)
);

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_skills_idx on public.profiles using gin (skills);
create index if not exists profiles_name_trgm_idx on public.profiles using gin (full_name gin_trgm_ops);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create the profile automatically whenever a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
begin
  begin
    v_role := coalesce(new.raw_user_meta_data ->> 'role', 'client')::public.user_role;
  exception when others then
    v_role := 'client';
  end;

  -- 'admin' can never be self-assigned through sign-up metadata.
  if v_role = 'admin' then
    v_role := 'client';
  end if;

  insert into public.profiles (id, email, role, full_name, avatar_url)
  values (
    new.id,
    new.email,
    v_role,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'user'), '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- categories
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  description text,
  icon        text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- projects
-- ----------------------------------------------------------------------------
create table if not exists public.projects (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.profiles (id) on delete cascade,
  category_id       uuid references public.categories (id) on delete set null,
  title             text not null,
  description       text not null,
  skills            text[] not null default '{}',
  budget_min        numeric(12, 2) not null default 0,
  budget_max        numeric(12, 2) not null default 0,
  currency          text not null default 'USD',
  project_type      public.project_type not null default 'fixed',
  experience_level  public.experience_level,
  deadline          date,
  duration_days     integer,
  status            public.project_status not null default 'open',
  selected_proposal_id uuid,
  developer_id      uuid references public.profiles (id) on delete set null,
  proposals_count   integer not null default 0,
  views_count       integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint projects_title_len check (char_length(title) between 8 and 140),
  constraint projects_description_len check (char_length(description) >= 30),
  constraint projects_budget_range check (budget_min >= 0 and budget_max >= budget_min)
);

create index if not exists projects_status_idx on public.projects (status);
create index if not exists projects_client_idx on public.projects (client_id);
create index if not exists projects_developer_idx on public.projects (developer_id);
create index if not exists projects_category_idx on public.projects (category_id);
create index if not exists projects_skills_idx on public.projects using gin (skills);
create index if not exists projects_created_idx on public.projects (created_at desc);
create index if not exists projects_search_idx on public.projects using gin ((title || ' ' || description) gin_trgm_ops);

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- proposals
-- ----------------------------------------------------------------------------
create table if not exists public.proposals (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  developer_id  uuid not null references public.profiles (id) on delete cascade,
  cover_letter  text not null,
  bid_amount    numeric(12, 2) not null,
  delivery_days integer not null,
  status        public.proposal_status not null default 'pending',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (project_id, developer_id),
  constraint proposals_bid_positive check (bid_amount > 0),
  constraint proposals_delivery_positive check (delivery_days between 1 and 3650),
  constraint proposals_cover_len check (char_length(cover_letter) >= 20)
);

create index if not exists proposals_project_idx on public.proposals (project_id);
create index if not exists proposals_developer_idx on public.proposals (developer_id);
create index if not exists proposals_status_idx on public.proposals (status);

drop trigger if exists proposals_set_updated_at on public.proposals;
create trigger proposals_set_updated_at
  before update on public.proposals
  for each row execute function public.set_updated_at();

alter table public.projects
  drop constraint if exists projects_selected_proposal_fk;
alter table public.projects
  add constraint projects_selected_proposal_fk
  foreign key (selected_proposal_id) references public.proposals (id) on delete set null;

-- Keep projects.proposals_count in sync.
create or replace function public.sync_proposals_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.projects
       set proposals_count = proposals_count + 1
     where id = new.project_id;
  elsif tg_op = 'DELETE' then
    update public.projects
       set proposals_count = greatest(proposals_count - 1, 0)
     where id = old.project_id;
  end if;
  return null;
end;
$$;

drop trigger if exists proposals_count_trigger on public.proposals;
create trigger proposals_count_trigger
  after insert or delete on public.proposals
  for each row execute function public.sync_proposals_count();

-- ----------------------------------------------------------------------------
-- workspaces — created when a client accepts a proposal
-- ----------------------------------------------------------------------------
create table if not exists public.workspaces (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null unique references public.projects (id) on delete cascade,
  proposal_id   uuid references public.proposals (id) on delete set null,
  client_id     uuid not null references public.profiles (id) on delete cascade,
  developer_id  uuid not null references public.profiles (id) on delete cascade,
  status        public.project_status not null default 'pending',
  deadline      date,
  started_at    timestamptz,
  submitted_at  timestamptz,
  completed_at  timestamptz,
  -- ---- payment fields (prepared, NOT wired to any provider in this MVP) ----
  project_amount           numeric(12, 2) not null default 0,
  platform_fee_percentage  numeric(5, 2) not null default 10,
  platform_fee_amount      numeric(12, 2)
    generated always as (round(project_amount * platform_fee_percentage / 100.0, 2)) stored,
  developer_amount         numeric(12, 2)
    generated always as (project_amount - round(project_amount * platform_fee_percentage / 100.0, 2)) stored,
  payment_status           public.payment_status not null default 'unpaid',
  currency                 text not null default 'USD',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint workspaces_amount_positive check (project_amount >= 0),
  constraint workspaces_fee_range check (platform_fee_percentage >= 0 and platform_fee_percentage <= 50),
  constraint workspaces_distinct_parties check (client_id <> developer_id)
);

create index if not exists workspaces_client_idx on public.workspaces (client_id);
create index if not exists workspaces_developer_idx on public.workspaces (developer_id);
create index if not exists workspaces_status_idx on public.workspaces (status);

drop trigger if exists workspaces_set_updated_at on public.workspaces;
create trigger workspaces_set_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- milestones
-- ----------------------------------------------------------------------------
create table if not exists public.milestones (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title        text not null,
  description  text,
  amount       numeric(12, 2) not null default 0,
  due_date     date,
  status       public.milestone_status not null default 'pending',
  position     integer not null default 0,
  submitted_at timestamptz,
  approved_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint milestones_amount_positive check (amount >= 0),
  constraint milestones_title_len check (char_length(title) between 3 and 140)
);

create index if not exists milestones_workspace_idx on public.milestones (workspace_id, position);

drop trigger if exists milestones_set_updated_at on public.milestones;
create trigger milestones_set_updated_at
  before update on public.milestones
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- tasks
-- ----------------------------------------------------------------------------
create table if not exists public.tasks (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  milestone_id uuid references public.milestones (id) on delete set null,
  title        text not null,
  description  text,
  status       public.task_status not null default 'todo',
  assignee_id  uuid references public.profiles (id) on delete set null,
  due_date     date,
  position     integer not null default 0,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint tasks_title_len check (char_length(title) between 2 and 200)
);

create index if not exists tasks_workspace_idx on public.tasks (workspace_id, position);

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- project_files — metadata for objects stored in Supabase Storage
-- ----------------------------------------------------------------------------
create table if not exists public.project_files (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  uploader_id  uuid not null references public.profiles (id) on delete cascade,
  file_name    text not null,
  storage_path text not null,
  file_size    bigint not null default 0,
  mime_type    text,
  created_at   timestamptz not null default now()
);

create index if not exists project_files_workspace_idx on public.project_files (workspace_id, created_at desc);

-- ----------------------------------------------------------------------------
-- conversations / messages
-- ----------------------------------------------------------------------------
create table if not exists public.conversations (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.projects (id) on delete cascade,
  client_id       uuid not null references public.profiles (id) on delete cascade,
  developer_id    uuid not null references public.profiles (id) on delete cascade,
  last_message_at timestamptz,
  created_at      timestamptz not null default now(),
  unique (project_id, developer_id),
  constraint conversations_distinct_parties check (client_id <> developer_id)
);

create index if not exists conversations_client_idx on public.conversations (client_id, last_message_at desc);
create index if not exists conversations_developer_idx on public.conversations (developer_id, last_message_at desc);

create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  body            text not null,
  read_at         timestamptz,
  created_at      timestamptz not null default now(),
  constraint messages_body_len check (char_length(body) between 1 and 4000)
);

create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);

-- ----------------------------------------------------------------------------
-- violations — every blocked (never delivered) message is recorded here
-- ----------------------------------------------------------------------------
create table if not exists public.violations (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null,
  content         text not null,
  reasons         text[] not null default '{}',
  severity        integer not null default 1,
  source          text not null default 'chat',
  created_at      timestamptz not null default now()
);

create index if not exists violations_user_idx on public.violations (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- reports — user complaints + automatic moderation reports
-- ----------------------------------------------------------------------------
create table if not exists public.reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_id      uuid references public.profiles (id) on delete set null,
  reported_user_id uuid not null references public.profiles (id) on delete cascade,
  project_id       uuid references public.projects (id) on delete set null,
  message_id       uuid references public.messages (id) on delete set null,
  reason           text not null,
  description      text,
  status           public.report_status not null default 'open',
  is_automatic     boolean not null default false,
  resolution_note  text,
  resolved_by      uuid references public.profiles (id) on delete set null,
  resolved_at      timestamptz,
  created_at       timestamptz not null default now()
);

create index if not exists reports_status_idx on public.reports (status, created_at desc);
create index if not exists reports_reported_idx on public.reports (reported_user_id);

-- ----------------------------------------------------------------------------
-- reviews
-- ----------------------------------------------------------------------------
create table if not exists public.reviews (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  project_id   uuid not null references public.projects (id) on delete cascade,
  reviewer_id  uuid not null references public.profiles (id) on delete cascade,
  reviewee_id  uuid not null references public.profiles (id) on delete cascade,
  rating       integer not null,
  comment      text,
  created_at   timestamptz not null default now(),
  unique (workspace_id, reviewer_id),
  constraint reviews_rating_range check (rating between 1 and 5),
  constraint reviews_distinct_parties check (reviewer_id <> reviewee_id)
);

create index if not exists reviews_reviewee_idx on public.reviews (reviewee_id, created_at desc);

-- ----------------------------------------------------------------------------
-- notifications
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  type       text not null,
  title      text not null,
  body       text,
  link       text,
  is_read    boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on public.notifications (user_id, is_read, created_at desc);
