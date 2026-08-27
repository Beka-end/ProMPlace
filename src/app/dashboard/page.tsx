import type { Metadata } from "next";
import Link from "next/link";
import {
  Bell, Briefcase, CheckCircle2, Clock, FileText, Send, TrendingUp, Wallet,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProjectCard, type ProjectCardData } from "@/components/projects/project-card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { PROJECT_STATUS, PROPOSAL_STATUS } from "@/lib/constants";
import { formatDate, formatMoney, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Briefcase;
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="card p-5">
      <Icon className="size-5 text-brand-500" />
      <p className="mt-3 text-2xl font-bold text-slate-900">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
      {hint ? <p className="mt-1 text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const supabase = await createClient();
  const isClient = user.profile.role === "client";
  const isDeveloper = user.profile.role === "developer";

  const [{ data: workspaces }, { data: notifications }] = await Promise.all([
    supabase
      .from("workspaces")
      .select("*, projects(title)")
      .or(`client_id.eq.${user.id},developer_id.eq.${user.id}`)
      .order("updated_at", { ascending: false }),
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const activeWorkspaces = (workspaces ?? []).filter(
    (workspace) => workspace.status !== "completed" && workspace.status !== "cancelled",
  );
  const completedWorkspaces = (workspaces ?? []).filter(
    (workspace) => workspace.status === "completed",
  );

  const { data: projects } = isClient
    ? await supabase
        .from("projects")
        .select("*, categories(name)")
        .eq("client_id", user.id)
        .order("created_at", { ascending: false })
    : { data: null };

  const { data: proposals } = isDeveloper
    ? await supabase
        .from("proposals")
        .select("*, projects(id, title, status, currency)")
        .eq("developer_id", user.id)
        .order("created_at", { ascending: false })
        .limit(6)
    : { data: null };

  const earnings = completedWorkspaces
    .filter((workspace) => workspace.developer_id === user.id)
    .reduce((sum, workspace) => sum + Number(workspace.developer_amount ?? 0), 0);

  const spent = completedWorkspaces
    .filter((workspace) => workspace.client_id === user.id)
    .reduce((sum, workspace) => sum + Number(workspace.project_amount ?? 0), 0);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Hello, {user.profile.full_name.split(" ")[0]}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 capitalize">{user.profile.role} account</p>
        </div>
        {isClient ? <ButtonLink href="/projects/new">Post a project</ButtonLink> : null}
        {isDeveloper ? <ButtonLink href="/projects">Find work</ButtonLink> : null}
      </div>

      {user.profile.is_blocked ? (
        <Alert tone="danger" title="Your account is blocked" className="mt-6">
          {user.profile.blocked_reason ??
            "You cannot post projects, send proposals or use the chat. Contact support if you think this is a mistake."}
        </Alert>
      ) : user.profile.violation_count > 0 ? (
        <Alert tone="warning" title="Chat policy warning" className="mt-6">
          {user.profile.violation_count} of your messages were blocked for containing contact or
          payment details. Repeated attempts lead to your account being blocked.
        </Alert>
      ) : null}

      {/* ------------------------------------------------------------ stats */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isClient ? (
          <>
            <StatCard icon={Briefcase} label="Projects posted" value={projects?.length ?? 0} />
            <StatCard
              icon={FileText}
              label="Proposals received"
              value={(projects ?? []).reduce((sum, project) => sum + project.proposals_count, 0)}
            />
            <StatCard icon={Clock} label="Active projects" value={activeWorkspaces.length} />
            <StatCard icon={Wallet} label="Spent on completed work" value={formatMoney(spent)} />
          </>
        ) : (
          <>
            <StatCard icon={Send} label="Proposals sent" value={proposals?.length ?? 0} />
            <StatCard icon={Clock} label="Active projects" value={activeWorkspaces.length} />
            <StatCard
              icon={CheckCircle2}
              label="Completed"
              value={user.profile.completed_projects}
            />
            <StatCard
              icon={TrendingUp}
              label="Earned (net of commission)"
              value={formatMoney(earnings || user.profile.total_earned)}
            />
          </>
        )}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-8">
          {/* -------------------------------------------------- workspaces */}
          <section>
            <h2 className="text-lg font-semibold text-slate-900">Active workspaces</h2>
            <p className="mt-1 mb-4 text-sm text-slate-500">
              Projects where a developer has been selected.
            </p>

            {activeWorkspaces.length > 0 ? (
              <ul className="grid gap-3">
                {activeWorkspaces.map((workspace) => {
                  const status = PROJECT_STATUS[workspace.status];
                  return (
                    <li key={workspace.id}>
                      <Link
                        href={`/workspace/${workspace.id}`}
                        className="card flex flex-wrap items-center gap-4 p-5 transition-shadow hover:shadow-md"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-900">
                            {workspace.projects?.title}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Deadline {formatDate(workspace.deadline)} ·{" "}
                            {formatMoney(workspace.project_amount, workspace.currency)}
                          </p>
                        </div>
                        <Badge className={status.className}>{status.label}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="card">
                <EmptyState
                  icon={<Briefcase className="size-10" />}
                  title="No active workspaces"
                  description={
                    isClient
                      ? "Post a project and hire a developer to open a workspace."
                      : "Send proposals — a workspace opens when a client selects you."
                  }
                  action={
                    <ButtonLink href={isClient ? "/projects/new" : "/projects"}>
                      {isClient ? "Post a project" : "Browse projects"}
                    </ButtonLink>
                  }
                />
              </div>
            )}
          </section>

          {/* ------------------------------------------------ client: projects */}
          {isClient ? (
            <section>
              <h2 className="text-lg font-semibold text-slate-900">My projects</h2>
              <p className="mt-1 mb-4 text-sm text-slate-500">
                Everything you have posted, including drafts.
              </p>

              {projects && projects.length > 0 ? (
                <ul className="grid gap-4">
                  {(projects as ProjectCardData[]).map((project) => (
                    <li key={project.id}>
                      <ProjectCard project={project} showStatus />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="card">
                  <EmptyState
                    title="You have not posted a project yet"
                    description="Describe what you need built and start receiving proposals today."
                    action={<ButtonLink href="/projects/new">Post your first project</ButtonLink>}
                  />
                </div>
              )}
            </section>
          ) : null}

          {/* -------------------------------------------- developer: proposals */}
          {isDeveloper ? (
            <section>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900">Recent proposals</h2>
                <Link href="/proposals" className="text-sm font-medium text-brand-600 hover:text-brand-700">
                  See all
                </Link>
              </div>

              {proposals && proposals.length > 0 ? (
                <ul className="mt-4 card divide-y divide-slate-100 overflow-hidden">
                  {proposals.map((proposal) => {
                    const status = PROPOSAL_STATUS[proposal.status];
                    return (
                      <li key={proposal.id}>
                        <Link
                          href={`/projects/${proposal.project_id}`}
                          className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-slate-50"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {proposal.projects?.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {formatMoney(proposal.bid_amount, proposal.projects?.currency ?? "USD")} ·{" "}
                              {proposal.delivery_days} days · sent {timeAgo(proposal.created_at)}
                            </p>
                          </div>
                          <Badge className={status.className}>{status.label}</Badge>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="card mt-4">
                  <EmptyState
                    title="No proposals yet"
                    description="Find a project that matches your skills and send your first proposal."
                    action={<ButtonLink href="/projects">Browse projects</ButtonLink>}
                  />
                </div>
              )}
            </section>
          ) : null}
        </div>

        {/* --------------------------------------------------- notifications */}
        <aside id="notifications" className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
              <Bell className="size-4 text-slate-400" />
              <p className="text-sm font-semibold text-slate-900">Notifications</p>
            </div>
            {notifications && notifications.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {notifications.map((notification) => (
                  <li key={notification.id}>
                    <Link
                      href={notification.link ?? "/dashboard"}
                      className="block px-5 py-3.5 hover:bg-slate-50"
                    >
                      <div className="flex items-start gap-2">
                        {!notification.is_read ? (
                          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                        ) : (
                          <span className="mt-1.5 size-1.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900">{notification.title}</p>
                          {notification.body ? (
                            <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                              {notification.body}
                            </p>
                          ) : null}
                          <p className="mt-1 text-[11px] text-slate-400">
                            {timeAgo(notification.created_at)}
                          </p>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-slate-400">Nothing new yet.</p>
            )}
          </div>

          {completedWorkspaces.length > 0 ? (
            <div className="card p-5">
              <p className="text-sm font-semibold text-slate-900">Completed</p>
              <ul className="mt-3 space-y-2">
                {completedWorkspaces.slice(0, 5).map((workspace) => (
                  <li key={workspace.id}>
                    <Link
                      href={`/workspace/${workspace.id}`}
                      className="flex items-center gap-2 text-sm text-slate-600 hover:text-brand-700"
                    >
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                      <span className="truncate">{workspace.projects?.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
