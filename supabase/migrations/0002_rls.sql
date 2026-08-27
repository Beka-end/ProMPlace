-- =============================================================================
-- DevMarket — 0002 access control
-- Security-definer helpers, grants and row level security policies.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- Helpers.  All are SECURITY DEFINER so that policies never recurse into the
-- table they protect (profiles in particular).
-- ----------------------------------------------------------------------------
create or replace function public.auth_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_user_blocked()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_blocked from public.profiles where id = auth.uid()), false);
$$;

-- True when the statement runs outside of the anon/authenticated API roles,
-- i.e. inside a SECURITY DEFINER routine or from a trusted server context.
create or replace function public.is_privileged_session()
returns boolean
language sql
stable
as $$
  select current_user not in ('authenticated', 'anon');
$$;

create or replace function public.is_project_owner(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.projects p
     where p.id = p_project_id and p.client_id = auth.uid()
  );
$$;

create or replace function public.is_project_member(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.projects p
     where p.id = p_project_id
       and (p.client_id = auth.uid() or p.developer_id = auth.uid())
  );
$$;

create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspaces w
     where w.id = p_workspace_id
       and (w.client_id = auth.uid() or w.developer_id = auth.uid())
  );
$$;

create or replace function public.is_workspace_client(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspaces w
     where w.id = p_workspace_id and w.client_id = auth.uid()
  );
$$;

create or replace function public.is_conversation_member(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.conversations c
     where c.id = p_conversation_id
       and (c.client_id = auth.uid() or c.developer_id = auth.uid())
  );
$$;

-- ----------------------------------------------------------------------------
-- Protected profile columns: only admins (or trusted server routines) may
-- change role, moderation state and reputation counters.
-- ----------------------------------------------------------------------------
-- NOTE: deliberately NOT security definer.  A trigger runs under the role of
-- the current execution context, so this way current_user is 'authenticated'
-- for a direct API update (and the guard applies) but the function owner for
-- an update made inside one of the SECURITY DEFINER routines below.
create or replace function public.guard_profile_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_privileged_session() or public.is_admin() then
    return new;
  end if;

  if new.role is distinct from old.role
     or new.is_blocked is distinct from old.is_blocked
     or new.blocked_reason is distinct from old.blocked_reason
     or new.violation_count is distinct from old.violation_count
     or new.rating is distinct from old.rating
     or new.reviews_count is distinct from old.reviews_count
     or new.completed_projects is distinct from old.completed_projects
     or new.total_earned is distinct from old.total_earned then
    raise exception 'PROTECTED_COLUMN: these profile fields cannot be changed by the user'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_columns on public.profiles;
create trigger profiles_guard_columns
  before update on public.profiles
  for each row execute function public.guard_profile_columns();

-- ----------------------------------------------------------------------------
-- Grants (Supabase applies these by default; repeated here so the schema is
-- self-contained and reproducible on a plain PostgreSQL instance).
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant select on public.categories, public.app_settings to anon, authenticated, service_role;
grant select, insert, update, delete on
  public.profiles, public.projects, public.proposals,
  public.tasks, public.project_files, public.conversations,
  public.reports, public.notifications
  to authenticated, service_role;
grant select on
  public.workspaces, public.messages, public.milestones,
  public.violations, public.reviews
  to authenticated, service_role;
grant insert, delete on public.milestones to authenticated, service_role;

-- Column level privileges close the gaps row level security cannot express:
--   * a chat message may be marked as read, never rewritten;
--   * a client may edit the shape of a milestone, but its status only moves
--     through set_milestone_status(), which checks who is allowed to move it;
--   * the money columns on a workspace are set once by accept_proposal() and
--     are not writable from the API at all.
grant update (read_at) on public.messages to authenticated;
grant update (title, description, amount, due_date, position) on public.milestones to authenticated;
grant update (deadline) on public.workspaces to authenticated;
grant all on public.workspaces, public.messages, public.milestones,
  public.violations, public.reviews to service_role;
grant all on public.app_settings, public.categories to service_role;

-- ----------------------------------------------------------------------------
-- Enable RLS everywhere
-- ----------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.categories      enable row level security;
alter table public.app_settings    enable row level security;
alter table public.projects        enable row level security;
alter table public.proposals       enable row level security;
alter table public.workspaces      enable row level security;
alter table public.milestones      enable row level security;
alter table public.tasks           enable row level security;
alter table public.project_files   enable row level security;
alter table public.conversations   enable row level security;
alter table public.messages        enable row level security;
alter table public.violations      enable row level security;
alter table public.reports         enable row level security;
alter table public.reviews         enable row level security;
alter table public.notifications   enable row level security;

-- ----------------------------------------------------------------------------
-- categories / app_settings — public read
-- ----------------------------------------------------------------------------
drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories
  for select to anon, authenticated using (true);

drop policy if exists categories_admin_write on public.categories;
create policy categories_admin_write on public.categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings
  for select to anon, authenticated using (true);

drop policy if exists app_settings_admin_write on public.app_settings;
create policy app_settings_admin_write on public.app_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- profiles
-- ----------------------------------------------------------------------------
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles
  for select to authenticated using (true);

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- projects
-- ----------------------------------------------------------------------------
drop policy if exists projects_read on public.projects;
create policy projects_read on public.projects
  for select to authenticated using (
    status in ('open', 'completed')
    or client_id = auth.uid()
    or developer_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists projects_insert_client on public.projects;
create policy projects_insert_client on public.projects
  for insert to authenticated with check (
    client_id = auth.uid()
    and public.auth_role() = 'client'
    and not public.is_user_blocked()
  );

drop policy if exists projects_update_owner on public.projects;
create policy projects_update_owner on public.projects
  for update to authenticated
  using (
    (client_id = auth.uid() and status in ('draft', 'open'))
    or public.is_admin()
  )
  with check (
    (client_id = auth.uid() and status in ('draft', 'open', 'cancelled'))
    or public.is_admin()
  );

drop policy if exists projects_delete_owner on public.projects;
create policy projects_delete_owner on public.projects
  for delete to authenticated using (
    (client_id = auth.uid() and status in ('draft', 'open') and proposals_count = 0)
    or public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- proposals
-- ----------------------------------------------------------------------------
drop policy if exists proposals_read on public.proposals;
create policy proposals_read on public.proposals
  for select to authenticated using (
    developer_id = auth.uid()
    or public.is_project_owner(project_id)
    or public.is_admin()
  );

drop policy if exists proposals_insert_developer on public.proposals;
create policy proposals_insert_developer on public.proposals
  for insert to authenticated with check (
    developer_id = auth.uid()
    and public.auth_role() = 'developer'
    and not public.is_user_blocked()
    and exists (
      select 1 from public.projects p
       where p.id = project_id
         and p.status = 'open'
         and p.client_id <> auth.uid()
    )
  );

drop policy if exists proposals_update_developer on public.proposals;
create policy proposals_update_developer on public.proposals
  for update to authenticated
  using ((developer_id = auth.uid() and status = 'pending') or public.is_admin())
  with check ((developer_id = auth.uid() and status in ('pending', 'withdrawn')) or public.is_admin());

-- ----------------------------------------------------------------------------
-- workspaces — created only by accept_proposal(); members may not delete
-- ----------------------------------------------------------------------------
drop policy if exists workspaces_read on public.workspaces;
create policy workspaces_read on public.workspaces
  for select to authenticated using (
    client_id = auth.uid() or developer_id = auth.uid() or public.is_admin()
  );

-- Only the deadline is writable directly (see the column grants above); the
-- status and every amount move through the RPCs in 0003_functions.sql.
drop policy if exists workspaces_update_member on public.workspaces;
create policy workspaces_update_member on public.workspaces
  for update to authenticated
  using ((client_id = auth.uid() and status <> 'completed') or public.is_admin())
  with check (client_id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- milestones
-- ----------------------------------------------------------------------------
drop policy if exists milestones_read on public.milestones;
create policy milestones_read on public.milestones
  for select to authenticated using (public.is_workspace_member(workspace_id) or public.is_admin());

drop policy if exists milestones_write_client on public.milestones;
create policy milestones_write_client on public.milestones
  for insert to authenticated with check (public.is_workspace_client(workspace_id));

drop policy if exists milestones_update_client on public.milestones;
create policy milestones_update_client on public.milestones
  for update to authenticated
  using (public.is_workspace_client(workspace_id) or public.is_admin())
  with check (public.is_workspace_client(workspace_id) or public.is_admin());

drop policy if exists milestones_delete_client on public.milestones;
create policy milestones_delete_client on public.milestones
  for delete to authenticated using (public.is_workspace_client(workspace_id) or public.is_admin());

-- ----------------------------------------------------------------------------
-- tasks — both sides of the workspace collaborate on the task board
-- ----------------------------------------------------------------------------
drop policy if exists tasks_read on public.tasks;
create policy tasks_read on public.tasks
  for select to authenticated using (public.is_workspace_member(workspace_id) or public.is_admin());

drop policy if exists tasks_insert_member on public.tasks;
create policy tasks_insert_member on public.tasks
  for insert to authenticated with check (public.is_workspace_member(workspace_id));

drop policy if exists tasks_update_member on public.tasks;
create policy tasks_update_member on public.tasks
  for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

drop policy if exists tasks_delete_member on public.tasks;
create policy tasks_delete_member on public.tasks
  for delete to authenticated using (public.is_workspace_member(workspace_id));

-- ----------------------------------------------------------------------------
-- project_files
-- ----------------------------------------------------------------------------
drop policy if exists files_read on public.project_files;
create policy files_read on public.project_files
  for select to authenticated using (public.is_workspace_member(workspace_id) or public.is_admin());

drop policy if exists files_insert_member on public.project_files;
create policy files_insert_member on public.project_files
  for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and uploader_id = auth.uid());

drop policy if exists files_delete_owner on public.project_files;
create policy files_delete_owner on public.project_files
  for delete to authenticated
  using (uploader_id = auth.uid() or public.is_workspace_client(workspace_id) or public.is_admin());

-- ----------------------------------------------------------------------------
-- conversations / messages
-- Messages can only be created through public.send_message(): there is
-- deliberately no INSERT policy, so the contact filter cannot be bypassed.
-- ----------------------------------------------------------------------------
drop policy if exists conversations_read on public.conversations;
create policy conversations_read on public.conversations
  for select to authenticated using (
    client_id = auth.uid() or developer_id = auth.uid() or public.is_admin()
  );

drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages
  for select to authenticated using (
    public.is_conversation_member(conversation_id) or public.is_admin()
  );

drop policy if exists messages_update_read_state on public.messages;
create policy messages_update_read_state on public.messages
  for update to authenticated
  using (public.is_conversation_member(conversation_id) and sender_id <> auth.uid())
  with check (public.is_conversation_member(conversation_id));

-- ----------------------------------------------------------------------------
-- violations — visible to the offender and to admins, written by RPC only
-- ----------------------------------------------------------------------------
drop policy if exists violations_read on public.violations;
create policy violations_read on public.violations
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- reports
-- ----------------------------------------------------------------------------
drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_admin());

drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports
  for insert to authenticated with check (
    reporter_id = auth.uid()
    and reported_user_id <> auth.uid()
    and not public.is_user_blocked()
    and is_automatic = false
  );

drop policy if exists reports_update_admin on public.reports;
create policy reports_update_admin on public.reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- reviews — public inside the platform, written through leave_review()
-- ----------------------------------------------------------------------------
drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews
  for select to authenticated using (true);

-- ----------------------------------------------------------------------------
-- notifications
-- ----------------------------------------------------------------------------
drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications
  for select to authenticated using (user_id = auth.uid());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Realtime: the chat subscribes to inserts on public.messages.  Realtime
-- applies the SELECT policy above, so a subscriber only ever receives the
-- messages from their own conversations.
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
    ) then
      execute 'alter publication supabase_realtime add table public.messages';
    end if;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- Storage bucket for workspace files.  Object path convention:
--   <workspace_id>/<uuid>-<file name>
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.tables
              where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('project-files', 'project-files', false, 26214400)
    on conflict (id) do nothing;

    execute $p$drop policy if exists "workspace members read files" on storage.objects$p$;
    execute $p$create policy "workspace members read files" on storage.objects
      for select to authenticated
      using (
        bucket_id = 'project-files'
        and public.is_workspace_member(nullif((storage.foldername(name))[1], '')::uuid)
      )$p$;

    execute $p$drop policy if exists "workspace members upload files" on storage.objects$p$;
    execute $p$create policy "workspace members upload files" on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'project-files'
        and public.is_workspace_member(nullif((storage.foldername(name))[1], '')::uuid)
      )$p$;

    execute $p$drop policy if exists "workspace members delete files" on storage.objects$p$;
    execute $p$create policy "workspace members delete files" on storage.objects
      for delete to authenticated
      using (
        bucket_id = 'project-files'
        and public.is_workspace_member(nullif((storage.foldername(name))[1], '')::uuid)
      )$p$;
  end if;
end $$;
