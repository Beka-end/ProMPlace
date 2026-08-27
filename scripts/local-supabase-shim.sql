-- =============================================================================
-- LOCAL DEVELOPMENT / CI ONLY.
-- Recreates the tiny part of Supabase that the migrations depend on
-- (the auth schema, auth.uid() and the API roles) on a plain PostgreSQL server,
-- so that the schema, the RLS policies and the whole marketplace flow can be
-- tested without a hosted Supabase project.
--
-- This file is NEVER applied to a real Supabase database — Supabase provides
-- all of it out of the box.
-- =============================================================================

create schema if not exists auth;

create table if not exists auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text unique,
  encrypted_password text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now()
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;

create or replace function auth.role()
returns text
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'authenticated');
$$;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

grant usage on schema auth to anon, authenticated, service_role;
grant select on auth.users to service_role;

-- A login role that behaves like the Supabase API roles: it does NOT bypass
-- RLS, so tests exercise the real policies.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'apiuser') then
    create role apiuser login password 'apiuser' noinherit;
  end if;
end $$;
grant anon, authenticated, service_role to apiuser;
