import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarDays, Clock, Eye, Flag, Gauge, MessageSquare, Pencil, Users, Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { Avatar } from "@/components/ui/avatar";
import { Badge, SkillTag } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Stars } from "@/components/ui/stars";
import { ButtonLink, Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ProposalForm } from "@/components/proposals/proposal-form";
import { ProposalItem, type ProposalWithDeveloper } from "@/components/proposals/proposal-item";
import { ProjectViewTracker } from "@/components/projects/view-tracker";
import { PROJECT_STATUS, PROPOSAL_STATUS, DEFAULT_PLATFORM_FEE_PERCENTAGE } from "@/lib/constants";
import { formatDate, formatMoney, formatRange, timeAgo } from "@/lib/utils";
import { openConversationAction } from "@/lib/actions/proposals";
import { cancelProjectAction, deleteProjectAction } from "@/lib/actions/projects";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("title").eq("id", id).single();
  return { title: data?.title ?? "Project" };
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const user = await getSessionUser();

  const { data: project } = await supabase
    .from("projects")
    .select("*, categories(name), profiles!projects_client_id_fkey(id, full_name, avatar_url, country, city, rating, reviews_count, created_at)")
    .eq("id", id)
    .single();

  if (!project) notFound();

  const client = project.profiles;
  const isOwner = user?.id === project.client_id;
  const isDeveloper = user?.profile.role === "developer";
  const status = PROJECT_STATUS[project.status];

  const [{ data: proposals }, { data: myProposal }, { data: workspace }, { data: feeSetting }] =
    await Promise.all([
      isOwner
        ? supabase
            .from("proposals")
            .select("*, profiles(id, full_name, avatar_url, headline, rating, reviews_count, completed_projects, skills)")
            .eq("project_id", id)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: null }),
      user && isDeveloper
        ? supabase.from("proposals").select("*").eq("project_id", id).eq("developer_id", user.id).maybeSingle()
        : Promise.resolve({ data: null }),
      user
        ? supabase.from("workspaces").select("id, status").eq("project_id", id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from("app_settings").select("value").eq("key", "platform_fee_percentage").maybeSingle(),
    ]);

  const platformFee = Number(feeSetting?.value ?? DEFAULT_PLATFORM_FEE_PERCENTAGE);
  const suggested = Math.round(((project.budget_min + project.budget_max) / 2) || project.budget_max || 500);

  const facts = [
    { icon: Wallet, label: "Budget", value: formatRange(project.budget_min, project.budget_max, project.currency) },
    { icon: Clock, label: "Duration", value: project.duration_days ? `${project.duration_days} days` : "Flexible" },
    { icon: CalendarDays, label: "Deadline", value: formatDate(project.deadline) },
    { icon: Gauge, label: "Level", value: project.experience_level ?? "Any" },
    { icon: Users, label: "Proposals", value: String(project.proposals_count) },
    { icon: Eye, label: "Views", value: String(project.views_count) },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {user && !isOwner ? <ProjectViewTracker projectId={project.id} /> : null}
      {error ? (
        <Alert tone="danger" className="mb-6">
          {error}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* ------------------------------------------------------ main column */}
        <div className="space-y-6">
          <div className="card p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={status.className}>{status.label}</Badge>
              <span className="text-xs text-slate-500">
                {project.categories?.name ?? "General"} · posted {timeAgo(project.created_at)}
              </span>
              {isOwner && ["draft", "open"].includes(project.status) ? (
                <ButtonLink href={`/projects/${project.id}/edit`} variant="ghost" size="sm" className="ml-auto">
                  <Pencil className="size-3.5" />
                  Edit
                </ButtonLink>
              ) : null}
            </div>

            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{project.title}</h1>

            <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-slate-100 py-5 sm:grid-cols-3">
              {facts.map(({ icon: Icon, label, value }) => (
                <div key={label}>
                  <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Icon className="size-3.5" />
                    {label}
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900 capitalize">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="prose-block mt-6">{project.description}</div>

            {project.skills.length > 0 ? (
              <div className="mt-6">
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Skills required
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {project.skills.map((skill) => (
                    <SkillTag key={skill}>{skill}</SkillTag>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* ------------------------------------------------------ proposals */}
          {isOwner ? (
            <section>
              <h2 className="text-lg font-semibold text-slate-900">
                Proposals ({proposals?.length ?? 0})
              </h2>
              <p className="mt-1 mb-4 text-sm text-slate-500">
                Compare the price, the delivery time and the plan. Hiring opens a shared workspace.
              </p>

              {proposals && proposals.length > 0 ? (
                <ul className="space-y-4">
                  {(proposals as ProposalWithDeveloper[]).map((proposal) => (
                    <li key={proposal.id}>
                      <ProposalItem
                        proposal={proposal}
                        currency={project.currency}
                        canDecide={project.status === "open"}
                        projectId={project.id}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="card">
                  <EmptyState
                    icon={<Users className="size-10" />}
                    title="No proposals yet"
                    description="Developers usually respond within a day. A clear brief and a realistic budget help."
                  />
                </div>
              )}
            </section>
          ) : null}
        </div>

        {/* ----------------------------------------------------------- aside */}
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          {isOwner && ["draft", "open"].includes(project.status) ? (
            <div className="card p-5">
              <p className="text-sm font-semibold text-slate-900">Manage this project</p>
              <p className="mt-1 text-xs text-slate-500">
                {project.proposals_count > 0
                  ? "Developers have already responded, so the project can be closed but not deleted."
                  : "No proposals yet, so this project can still be removed entirely."}
              </p>
              <form action={cancelProjectAction} className="mt-4">
                <input type="hidden" name="projectId" value={project.id} />
                <Button type="submit" variant="outline" className="w-full">
                  Close to new proposals
                </Button>
              </form>
              {project.proposals_count === 0 ? (
                <form action={deleteProjectAction} className="mt-2">
                  <input type="hidden" name="projectId" value={project.id} />
                  <Button type="submit" variant="ghost" className="w-full text-rose-600 hover:bg-rose-50">
                    Delete project
                  </Button>
                </form>
              ) : null}
            </div>
          ) : null}

          {workspace ? (
            <div className="card p-5">
              <p className="text-sm font-semibold text-slate-900">This project has a workspace</p>
              <p className="mt-1 text-sm text-slate-500">
                Chat, tasks, milestones and files live there.
              </p>
              <ButtonLink href={`/workspace/${workspace.id}`} className="mt-4 w-full">
                Open workspace
              </ButtonLink>
            </div>
          ) : null}

          {!user ? (
            <div className="card p-5">
              <p className="text-sm font-semibold text-slate-900">Want to work on this?</p>
              <p className="mt-1 text-sm text-slate-500">
                Create a developer account to send a proposal.
              </p>
              <ButtonLink href={`/register?role=developer`} className="mt-4 w-full">
                Join as a developer
              </ButtonLink>
              <ButtonLink href="/login" variant="outline" className="mt-2 w-full">
                Sign in
              </ButtonLink>
            </div>
          ) : null}

          {isDeveloper && project.status === "open" && !myProposal ? (
            <div className="card p-5">
              <h2 className="text-sm font-semibold text-slate-900">Send a proposal</h2>
              <p className="mt-1 mb-4 text-xs text-slate-500">
                The client sees your price, timeline and plan side by side with the others.
              </p>
              <ProposalForm
                projectId={project.id}
                currency={project.currency}
                suggestedAmount={suggested}
                platformFee={platformFee}
              />
            </div>
          ) : null}

          {isDeveloper && myProposal ? (
            <div className="card p-5">
              <p className="text-sm font-semibold text-slate-900">Your proposal</p>
              <div className="mt-3 flex items-center justify-between text-sm">
                <span className="text-slate-500">Price</span>
                <span className="font-semibold text-slate-900">
                  {formatMoney(myProposal.bid_amount, project.currency)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-sm">
                <span className="text-slate-500">Delivery</span>
                <span className="font-semibold text-slate-900">{myProposal.delivery_days} days</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-sm">
                <span className="text-slate-500">Status</span>
                <Badge className={PROPOSAL_STATUS[myProposal.status].className}>
                  {PROPOSAL_STATUS[myProposal.status].label}
                </Badge>
              </div>
              <form action={openConversationAction} className="mt-4">
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="developerId" value={user!.id} />
                <Button type="submit" variant="outline" className="w-full">
                  <MessageSquare className="size-4" />
                  Open chat with the client
                </Button>
              </form>
            </div>
          ) : null}

          {isDeveloper && project.status !== "open" && !myProposal ? (
            <Alert tone="info">This project is no longer accepting proposals.</Alert>
          ) : null}

          {/* ------------------------------------------------- about the client */}
          <div className="card p-5">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              About the client
            </p>
            <div className="mt-3 flex items-center gap-3">
              <Avatar name={client?.full_name} url={client?.avatar_url} />
              <div className="min-w-0">
                <Link
                  href={`/profile/${client?.id}`}
                  className="block truncate text-sm font-semibold text-slate-900 hover:text-brand-700"
                >
                  {client?.full_name}
                </Link>
                <p className="truncate text-xs text-slate-500">
                  {[client?.city, client?.country].filter(Boolean).join(", ") || "Location not set"}
                </p>
              </div>
            </div>
            <div className="mt-3 space-y-1.5 text-xs text-slate-500">
              <div className="flex items-center justify-between">
                <span>Rating</span>
                <Stars value={client?.rating} showValue count={client?.reviews_count} />
              </div>
              <div className="flex items-center justify-between">
                <span>Member since</span>
                <span>{formatDate(client?.created_at)}</span>
              </div>
            </div>

            {user && !isOwner ? (
              <Link
                href={`/report?user=${client?.id}&project=${project.id}`}
                className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-rose-600"
              >
                <Flag className="size-3.5" />
                Report this project
              </Link>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
