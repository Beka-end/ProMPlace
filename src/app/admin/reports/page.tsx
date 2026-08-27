import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/empty-state";
import { REPORT_STATUS } from "@/lib/constants";
import { resolveReportAction, blockUserAction } from "@/lib/actions/admin";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin · Reports" };

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();
  const filters = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("reports")
    .select(
      "*, reported:profiles!reports_reported_user_id_fkey(id, full_name, violation_count, is_blocked), reporter:profiles!reports_reporter_id_fkey(id, full_name)",
    )
    .order("created_at", { ascending: false });

  if (filters.status) {
    query = query.eq("status", filters.status as "open" | "reviewing" | "resolved" | "dismissed");
  }

  const { data: reports } = await query.limit(80);

  return (
    <div className="space-y-6">
      <form className="card flex flex-wrap items-center gap-3 p-4">
        <Select name="status" defaultValue={filters.status ?? ""} className="max-w-52" aria-label="Status">
          <option value="">All reports</option>
          <option value="open">Open</option>
          <option value="reviewing">Reviewing</option>
          <option value="resolved">Resolved</option>
          <option value="dismissed">Dismissed</option>
        </Select>
        <Button type="submit">Filter</Button>
      </form>

      {reports && reports.length > 0 ? (
        <ul className="space-y-4">
          {reports.map((report) => {
            const status = REPORT_STATUS[report.status];
            return (
              <li key={report.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={status.className}>{status.label}</Badge>
                      <Badge className="bg-slate-100 text-slate-700 ring-slate-200">
                        {report.reason.replace("_", " ")}
                      </Badge>
                      {report.is_automatic ? (
                        <Badge className="bg-violet-50 text-violet-700 ring-violet-200">
                          automatic
                        </Badge>
                      ) : null}
                    </div>

                    <p className="mt-2.5 text-sm text-slate-900">
                      Reported:{" "}
                      <Link
                        href={`/profile/${report.reported?.id}`}
                        className="font-semibold hover:text-brand-700"
                      >
                        {report.reported?.full_name ?? "User"}
                      </Link>
                      {report.reported?.violation_count ? (
                        <span className="ml-2 text-xs text-rose-600">
                          {report.reported.violation_count} violations
                        </span>
                      ) : null}
                      {report.reported?.is_blocked ? (
                        <span className="ml-2 text-xs font-medium text-rose-600">blocked</span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      By {report.reporter?.full_name ?? "the system"} ·{" "}
                      {formatDateTime(report.created_at)}
                      {report.project_id ? (
                        <>
                          {" · "}
                          <Link href={`/projects/${report.project_id}`} className="hover:text-brand-700">
                            view project
                          </Link>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>

                {report.description ? (
                  <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                    {report.description}
                  </p>
                ) : null}

                {report.resolution_note ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Resolution: {report.resolution_note}
                  </p>
                ) : null}

                {report.status === "open" || report.status === "reviewing" ? (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <form action={resolveReportAction} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="reportId" value={report.id} />
                      <input
                        type="text"
                        name="note"
                        placeholder="Resolution note"
                        className="w-56 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                        aria-label="Resolution note"
                      />
                      <select
                        name="status"
                        defaultValue="resolved"
                        className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                        aria-label="New status"
                      >
                        <option value="reviewing">Mark as reviewing</option>
                        <option value="resolved">Resolve</option>
                        <option value="dismissed">Dismiss</option>
                      </select>
                      <Button type="submit" size="sm">
                        Apply
                      </Button>
                    </form>

                    {report.reported && !report.reported.is_blocked ? (
                      <form action={blockUserAction} className="ml-auto">
                        <input type="hidden" name="userId" value={report.reported.id} />
                        <input
                          type="hidden"
                          name="reason"
                          value={`Blocked following a report: ${report.reason.replace("_", " ")}.`}
                        />
                        <Button type="submit" size="sm" variant="danger">
                          Block user
                        </Button>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="card">
          <EmptyState title="No reports" description="Nothing to moderate right now." />
        </div>
      )}
    </div>
  );
}
