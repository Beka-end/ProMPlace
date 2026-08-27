import Link from "next/link";
import { CalendarClock, Wallet } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge, SkillTag } from "@/components/ui/badge";
import { Stars } from "@/components/ui/stars";
import { Button } from "@/components/ui/button";
import { PROPOSAL_STATUS } from "@/lib/constants";
import { formatMoney, timeAgo } from "@/lib/utils";
import { acceptProposalAction, rejectProposalAction, openConversationAction } from "@/lib/actions/proposals";
import type { Tables } from "@/lib/database.types";

export interface ProposalWithDeveloper extends Tables<"proposals"> {
  profiles: Pick<
    Tables<"profiles">,
    "id" | "full_name" | "avatar_url" | "headline" | "rating" | "reviews_count" | "completed_projects" | "skills"
  > | null;
}

export function ProposalItem({
  proposal,
  currency,
  canDecide,
  projectId,
}: {
  proposal: ProposalWithDeveloper;
  currency: string;
  canDecide: boolean;
  projectId: string;
}) {
  const developer = proposal.profiles;
  const status = PROPOSAL_STATUS[proposal.status];

  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-start gap-4">
        <Avatar name={developer?.full_name} url={developer?.avatar_url} size="md" />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/profile/${developer?.id}`}
              className="font-semibold text-slate-900 hover:text-brand-700"
            >
              {developer?.full_name ?? "Developer"}
            </Link>
            <Badge className={status.className}>{status.label}</Badge>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{developer?.headline ?? ""}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <Stars value={developer?.rating} showValue count={developer?.reviews_count} />
            <span>{developer?.completed_projects ?? 0} projects delivered</span>
            <span>sent {timeAgo(proposal.created_at)}</span>
          </div>
        </div>

        <div className="text-right">
          <p className="inline-flex items-center gap-1.5 text-lg font-bold text-slate-900">
            <Wallet className="size-4 text-slate-400" />
            {formatMoney(proposal.bid_amount, currency)}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
            <CalendarClock className="size-3.5" />
            {proposal.delivery_days} days
          </p>
        </div>
      </div>

      <p className="prose-block mt-4 text-sm">{proposal.cover_letter}</p>

      {developer?.skills?.length ? (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {developer.skills.slice(0, 6).map((skill) => (
            <SkillTag key={skill}>{skill}</SkillTag>
          ))}
        </div>
      ) : null}

      {canDecide && proposal.status === "pending" ? (
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <form action={acceptProposalAction}>
            <input type="hidden" name="proposalId" value={proposal.id} />
            <input type="hidden" name="projectId" value={projectId} />
            <Button type="submit">Hire {developer?.full_name?.split(" ")[0] ?? "developer"}</Button>
          </form>

          <form action={openConversationAction}>
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="developerId" value={proposal.developer_id} />
            <Button type="submit" variant="outline">
              Ask a question
            </Button>
          </form>

          <form action={rejectProposalAction} className="ml-auto">
            <input type="hidden" name="proposalId" value={proposal.id} />
            <input type="hidden" name="projectId" value={projectId} />
            <Button type="submit" variant="ghost">
              Decline
            </Button>
          </form>
        </div>
      ) : null}
    </article>
  );
}
