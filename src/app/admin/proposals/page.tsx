import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/empty-state";
import { PROPOSAL_STATUS } from "@/lib/constants";
import { formatDate, formatMoney, truncate } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin · Proposals" };

export default async function AdminProposalsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();
  const filters = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("proposals")
    .select("*, projects(id, title, currency), profiles(id, full_name, violation_count)")
    .order("created_at", { ascending: false });

  if (filters.status) {
    query = query.eq("status", filters.status as keyof typeof PROPOSAL_STATUS);
  }

  const { data: proposals } = await query.limit(100);

  return (
    <div className="space-y-6">
      <form className="card flex flex-wrap items-center gap-3 p-4">
        <Select name="status" defaultValue={filters.status ?? ""} className="max-w-52" aria-label="Status">
          <option value="">All proposals</option>
          {Object.entries(PROPOSAL_STATUS).map(([value, meta]) => (
            <option key={value} value={value}>
              {meta.label}
            </option>
          ))}
        </Select>
        <Button type="submit">Filter</Button>
      </form>

      {proposals && proposals.length > 0 ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-3xl text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Project</th>
                <th className="px-4 py-3 font-medium">Developer</th>
                <th className="px-4 py-3 font-medium">Bid</th>
                <th className="px-4 py-3 font-medium">Delivery</th>
                <th className="px-4 py-3 font-medium">Cover letter</th>
                <th className="px-4 py-3 font-medium">Sent</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {proposals.map((proposal) => {
                const status = PROPOSAL_STATUS[proposal.status];
                return (
                  <tr key={proposal.id} className="hover:bg-slate-50">
                    <td className="max-w-56 px-5 py-3">
                      <Link
                        href={`/projects/${proposal.project_id}`}
                        className="block truncate font-medium text-slate-900 hover:text-brand-700"
                      >
                        {proposal.projects?.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/profile/${proposal.developer_id}`} className="hover:text-brand-700">
                        {proposal.profiles?.full_name ?? "—"}
                      </Link>
                      {proposal.profiles?.violation_count ? (
                        <span className="ml-1.5 text-xs text-rose-600">
                          ({proposal.profiles.violation_count})
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-medium whitespace-nowrap">
                      {formatMoney(proposal.bid_amount, proposal.projects?.currency ?? "USD")}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{proposal.delivery_days} days</td>
                    <td className="max-w-72 px-4 py-3 text-slate-500">
                      {truncate(proposal.cover_letter, 90)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                      {formatDate(proposal.created_at)}
                    </td>
                    <td className="px-5 py-3">
                      <Badge className={status.className}>{status.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card">
          <EmptyState title="No proposals yet" />
        </div>
      )}
    </div>
  );
}
