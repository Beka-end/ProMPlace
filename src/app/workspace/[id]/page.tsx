import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarDays, CheckCircle2, FileText, ListTodo, MessageSquare, Milestone as MilestoneIcon,
  PlayCircle, RotateCcw, Send, SquareKanban,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ChatPanel } from "@/components/chat/chat-panel";
import { StatusStepper } from "@/components/workspace/status-stepper";
import { PaymentCard } from "@/components/workspace/payment-card";
import { MilestonesPanel } from "@/components/workspace/milestones-panel";
import { TasksPanel } from "@/components/workspace/tasks-panel";
import { FilesPanel } from "@/components/workspace/files-panel";
import { ReviewForm } from "@/components/workspace/review-form";
import { Avatar } from "@/components/ui/avatar";
import { Badge, SkillTag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Stars } from "@/components/ui/stars";
import { PROJECT_STATUS } from "@/lib/constants";
import { cn, daysUntil, formatDate, formatMoney } from "@/lib/utils";
import { updateWorkspaceStatusAction } from "@/lib/actions/workspace";

export const metadata: Metadata = { title: "Workspace" };

const TABS = [
  { key: "overview", label: "Overview", icon: SquareKanban },
  { key: "chat", label: "Chat", icon: MessageSquare },
  { key: "tasks", label: "Tasks", icon: ListTodo },
  { key: "milestones", label: "Milestones", icon: MilestoneIcon },
  { key: "files", label: "Files", icon: FileText },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function WorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/workspace/${id}`);
  const supabase = await createClient();

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("*, projects(id, title, description, skills, currency, category_id, categories(name))")
    .eq("id", id)
    .single();

  if (!workspace) notFound();

  const isClient = workspace.client_id === user.id;
  const isDeveloper = workspace.developer_id === user.id;
  if (!isClient && !isDeveloper && user.profile.role !== "admin") notFound();

  const role: "client" | "developer" | "admin" = isClient
    ? "client"
    : isDeveloper
      ? "developer"
      : "admin";

  const activeTab: TabKey = (TABS.find((item) => item.key === tab)?.key ?? "overview") as TabKey;

  const [
    { data: people },
    { data: milestones },
    { data: tasks },
    { data: files },
    { data: conversation },
    { data: reviews },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, avatar_url, headline, role, rating, reviews_count, skills")
      .in("id", [workspace.client_id, workspace.developer_id]),
    supabase.from("milestones").select("*").eq("workspace_id", id).order("position"),
    supabase.from("tasks").select("*").eq("workspace_id", id).order("position"),
    supabase.from("project_files").select("*").eq("workspace_id", id).order("created_at", { ascending: false }),
    supabase
      .from("conversations")
      .select("id")
      .eq("project_id", workspace.project_id)
      .eq("developer_id", workspace.developer_id)
      .maybeSingle(),
    supabase.from("reviews").select("*").eq("workspace_id", id),
  ]);

  const client = people?.find((person) => person.id === workspace.client_id);
  const developer = people?.find((person) => person.id === workspace.developer_id);
  const other = isClient ? developer : client;
  const myReview = reviews?.find((review) => review.reviewer_id === user.id);
  const status = PROJECT_STATUS[workspace.status];
  const remaining = daysUntil(workspace.deadline);

  const messages = conversation
    ? (
        await supabase
          .from("messages")
          .select("id, conversation_id, sender_id, body, created_at")
          .eq("conversation_id", conversation.id)
          .order("created_at", { ascending: true })
          .limit(200)
      ).data
    : [];

  /** The transitions this user may perform from the current status. */
  const actions: Array<{ status: string; label: string; icon: typeof PlayCircle; variant?: "primary" | "outline" }> = [];
  if (workspace.status === "pending") {
    actions.push({ status: "in_progress", label: "Start work", icon: PlayCircle });
  }
  if (workspace.status === "in_progress" && isDeveloper) {
    actions.push({ status: "submitted", label: "Submit for review", icon: Send });
  }
  if (workspace.status === "revision" && isDeveloper) {
    actions.push({ status: "submitted", label: "Resubmit", icon: Send });
  }
  if (workspace.status === "submitted" && isClient) {
    actions.push({ status: "completed", label: "Accept & complete", icon: CheckCircle2 });
    actions.push({ status: "revision", label: "Request changes", icon: RotateCcw, variant: "outline" });
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* ------------------------------------------------------------ header */}
      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={status.className}>{status.label}</Badge>
              <span className="text-xs text-slate-500">
                {workspace.projects?.categories?.name ?? "Project"}
              </span>
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {workspace.projects?.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-4" />
                Deadline {formatDate(workspace.deadline)}
                {remaining !== null ? (
                  <span
                    className={cn(
                      "ml-1 font-medium",
                      remaining < 0 ? "text-rose-600" : remaining <= 7 ? "text-amber-600" : "text-slate-500",
                    )}
                  >
                    ({remaining < 0 ? `${Math.abs(remaining)} days overdue` : `${remaining} days left`})
                  </span>
                ) : null}
              </span>
              <span className="font-semibold text-slate-900">
                {formatMoney(workspace.project_amount, workspace.currency)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <form key={action.status} action={updateWorkspaceStatusAction}>
                <input type="hidden" name="workspaceId" value={workspace.id} />
                <input type="hidden" name="status" value={action.status} />
                <Button type="submit" variant={action.variant ?? "primary"}>
                  <action.icon className="size-4" />
                  {action.label}
                </Button>
              </form>
            ))}
          </div>
        </div>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <StatusStepper status={workspace.status} />
          {status.description ? (
            <p className="mt-3 text-xs text-slate-500">{status.description}</p>
          ) : null}
        </div>
      </div>

      {/* -------------------------------------------------------------- tabs */}
      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Workspace sections">
        {TABS.map((item) => {
          const active = item.key === activeTab;
          return (
            <Link
              key={item.key}
              href={`/workspace/${workspace.id}?tab=${item.key}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "border-brand-600 text-brand-700"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-900",
              )}
            >
              <item.icon className="size-4" />
              {item.label}
              {item.key === "tasks" && tasks?.length ? (
                <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-600">
                  {tasks.length}
                </span>
              ) : null}
              {item.key === "milestones" && milestones?.length ? (
                <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-600">
                  {milestones.length}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {activeTab === "overview" ? (
            <div className="space-y-6">
              <section className="card p-6">
                <h2 className="text-sm font-semibold text-slate-900">Project brief</h2>
                <div className="prose-block mt-3">{workspace.projects?.description}</div>
                {workspace.projects?.skills?.length ? (
                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {workspace.projects.skills.map((skill) => (
                      <SkillTag key={skill}>{skill}</SkillTag>
                    ))}
                  </div>
                ) : null}
                <Link
                  href={`/projects/${workspace.project_id}`}
                  className="mt-5 inline-block text-sm font-medium text-brand-600 hover:text-brand-700"
                >
                  View the original project page →
                </Link>
              </section>

              <section className="card p-6">
                <h2 className="text-sm font-semibold text-slate-900">Progress</h2>
                <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-slate-500">Milestones approved</dt>
                    <dd className="mt-1 text-lg font-bold text-slate-900">
                      {milestones?.filter((m) => m.status === "approved").length ?? 0}/
                      {milestones?.length ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Tasks done</dt>
                    <dd className="mt-1 text-lg font-bold text-slate-900">
                      {tasks?.filter((task) => task.status === "done").length ?? 0}/{tasks?.length ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Files shared</dt>
                    <dd className="mt-1 text-lg font-bold text-slate-900">{files?.length ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Started</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {formatDate(workspace.started_at ?? workspace.created_at)}
                    </dd>
                  </div>
                </dl>
              </section>

              {workspace.status === "completed" ? (
                <section className="card p-6">
                  <h2 className="text-sm font-semibold text-slate-900">Reviews</h2>
                  {myReview ? (
                    <Alert tone="success" className="mt-3">
                      You rated this project {myReview.rating}/5. Thank you.
                    </Alert>
                  ) : (
                    <div className="mt-4">
                      <ReviewForm workspaceId={workspace.id} revieweeName={other?.full_name ?? "them"} />
                    </div>
                  )}

                  {reviews && reviews.length > 0 ? (
                    <ul className="mt-6 space-y-4 border-t border-slate-100 pt-5">
                      {reviews.map((review) => {
                        const author = people?.find((person) => person.id === review.reviewer_id);
                        return (
                          <li key={review.id}>
                            <div className="flex items-center gap-2">
                              <Avatar name={author?.full_name} url={author?.avatar_url} size="xs" />
                              <span className="text-sm font-medium text-slate-900">
                                {author?.full_name}
                              </span>
                              <Stars value={review.rating} size={12} />
                            </div>
                            {review.comment ? (
                              <p className="mt-1.5 text-sm text-slate-600">{review.comment}</p>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </section>
              ) : null}
            </div>
          ) : null}

          {activeTab === "chat" ? (
            <div className="card flex h-[36rem] flex-col overflow-hidden bg-slate-50">
              {conversation ? (
                <ChatPanel
                  conversationId={conversation.id}
                  currentUserId={user.id}
                  initialMessages={messages ?? []}
                  participants={people ?? []}
                  disabled={user.profile.is_blocked}
                  disabledReason={user.profile.blocked_reason ?? undefined}
                />
              ) : (
                <p className="p-10 text-center text-sm text-slate-500">
                  The chat thread for this project is not available.
                </p>
              )}
            </div>
          ) : null}

          {activeTab === "tasks" ? (
            <TasksPanel
              workspaceId={workspace.id}
              tasks={tasks ?? []}
              milestones={milestones ?? []}
            />
          ) : null}

          {activeTab === "milestones" ? (
            <MilestonesPanel
              workspaceId={workspace.id}
              milestones={milestones ?? []}
              currency={workspace.currency}
              role={role}
            />
          ) : null}

          {activeTab === "files" ? (
            <FilesPanel
              workspaceId={workspace.id}
              files={files ?? []}
              uploaders={people ?? []}
            />
          ) : null}
        </div>

        {/* -------------------------------------------------------- sidebar */}
        <aside className="space-y-6">
          <div className="card p-5">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              {isClient ? "Your developer" : "Your client"}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <Avatar name={other?.full_name} url={other?.avatar_url} />
              <div className="min-w-0">
                <Link
                  href={`/profile/${other?.id}`}
                  className="block truncate text-sm font-semibold text-slate-900 hover:text-brand-700"
                >
                  {other?.full_name}
                </Link>
                <p className="truncate text-xs text-slate-500">{other?.headline ?? other?.role}</p>
              </div>
            </div>
            <div className="mt-3">
              <Stars value={other?.rating} showValue count={other?.reviews_count} />
            </div>
            <Link
              href={`/workspace/${workspace.id}?tab=chat`}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <MessageSquare className="size-4" />
              Open chat
            </Link>
          </div>

          <PaymentCard workspace={workspace} />
        </aside>
      </div>
    </div>
  );
}
