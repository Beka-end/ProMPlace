import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ReportForm } from "@/components/forms/report-form";
import { Avatar } from "@/components/ui/avatar";

export const metadata: Metadata = { title: "Report a user" };

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string; project?: string }>;
}) {
  const { user: reportedId, project: projectId } = await searchParams;
  await requireUser("/report");
  if (!reportedId) notFound();

  const supabase = await createClient();
  const { data: reported } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_url, headline, role")
    .eq("id", reportedId)
    .single();

  if (!reported) notFound();

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Report a user</h1>
      <p className="mt-1.5 mb-6 text-sm text-slate-500">
        Moderators review every report. Please describe what happened as precisely as you can.
      </p>

      <div className="card p-6">
        <div className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-5">
          <Avatar name={reported.full_name} url={reported.avatar_url} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{reported.full_name}</p>
            <p className="truncate text-xs text-slate-500 capitalize">
              {reported.headline ?? reported.role}
            </p>
          </div>
        </div>

        <ReportForm reportedUserId={reported.id} projectId={projectId ?? null} />
      </div>
    </div>
  );
}
