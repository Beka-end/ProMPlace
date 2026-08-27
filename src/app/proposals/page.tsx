import type { Metadata } from "next";
import Link from "next/link";
import { Send } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PROPOSAL_STATUS } from "@/lib/constants";
import { formatMoney, timeAgo, truncate } from "@/lib/utils";
import { withdrawProposalAction } from "@/lib/actions/proposals";

export const metadata: Metadata = { title: "My proposals" };

export default async function ProposalsPage() {
  const user = await requireRole("developer", "/proposals");
  const supabase = await createClient();

  const { data: proposals } = await supabase
    .from("proposals")
    .select("*, projects(id, title, status, currency, budget_min, budget_max)")
    .eq("developer_id", user.id)
    .order("created_at", { ascending: false });

  const { data: workspaces } = await supabase
    .from("workspaces")
    .select("id, project_id")
    .eq("developer_id", user.id);

  const grouped = {
    pending: (proposals ?? []).filter((proposal) => proposal.status === "pending"),
    accepted: (proposals ?? []).filter((proposal) => proposal.status === "accepted"),
    other: (proposals ?? []).filter((proposal) =>
      ["rejected", "withdrawn"].includes(proposal.status),
    ),
  };

  const sections = [
    { key: "pending", title: "Waiting for a decision", items: grouped.pending },
    { key: "accepted", title: "Accepted", items: grouped.accepted },
    { key: "other", title: "Closed", items: grouped.other },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My proposals</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {proposals?.length ?? 0} sent · {grouped.accepted.length} accepted
          </p>
        </div>
        <ButtonLink href="/projects">Find more projects</ButtonLink>
      </div>

      {proposals && proposals.length > 0 ? (
        <div className="mt-8 space-y-8">
          {sections
            .filter((section) => section.items.length > 0)
            .map((section) => (
              <section key={section.key}>
                <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
                  {section.title} ({section.items.length})
                </h2>
                <ul className="mt-3 space-y-3">
                  {section.items.map((proposal) => {
                    const status = PROPOSAL_STATUS[proposal.status];
                    const workspace = workspaces?.find(
                      (item) => item.project_id === proposal.project_id,
                    );

                    return (
                      <li key={proposal.id} className="card p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/projects/${proposal.project_id}`}
                              className="font-semibold text-slate-900 hover:text-brand-700"
                            >
                              {proposal.projects?.title}
                            </Link>
                            <p className="mt-1 text-xs text-slate-500">
                              Sent {timeAgo(proposal.created_at)} · client budget{" "}
                              {formatMoney(proposal.projects?.budget_max, proposal.projects?.currency ?? "USD")}
                            </p>
                          </div>
                          <Badge className={status.className}>{status.label}</Badge>
                        </div>

                        <p className="mt-3 text-sm text-slate-600">
                          {truncate(proposal.cover_letter, 220)}
                        </p>

                        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-sm">
                          <span className="font-semibold text-slate-900">
                            {formatMoney(proposal.bid_amount, proposal.projects?.currency ?? "USD")}
                          </span>
                          <span className="text-slate-500">{proposal.delivery_days} days</span>

                          <div className="ml-auto flex gap-2">
                            {workspace ? (
                              <ButtonLink href={`/workspace/${workspace.id}`} size="sm">
                                Open workspace
                              </ButtonLink>
                            ) : null}
                            {proposal.status === "pending" ? (
                              <form action={withdrawProposalAction}>
                                <input type="hidden" name="proposalId" value={proposal.id} />
                                <Button type="submit" size="sm" variant="ghost">
                                  Withdraw
                                </Button>
                              </form>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
        </div>
      ) : (
        <div className="card mt-8">
          <EmptyState
            icon={<Send className="size-10" />}
            title="No proposals yet"
            description="Browse open projects and send your first proposal. Clients usually reply within a day."
            action={<ButtonLink href="/projects">Browse projects</ButtonLink>}
          />
        </div>
      )}
    </div>
  );
}
