import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/empty-state";
import { PROJECT_STATUS } from "@/lib/constants";
import { formatDate, formatRange } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin · Projects" };

export default async function AdminProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await requireAdmin();
  const filters = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("projects")
    .select("*, client:profiles!projects_client_id_fkey(id, full_name), developer:profiles!projects_developer_id_fkey(id, full_name)")
    .order("created_at", { ascending: false });

  if (filters.q) {
    const term = filters.q.replace(/[%,()]/g, " ").trim();
    if (term) query = query.ilike("title", `%${term}%`);
  }
  if (filters.status) {
    query = query.eq("status", filters.status as keyof typeof PROJECT_STATUS);
  }

  const { data: projects } = await query.limit(100);

  return (
    <div className="space-y-6">
      <form className="card grid gap-3 p-4 sm:grid-cols-[1fr_200px_auto]">
        <Input name="q" defaultValue={filters.q ?? ""} placeholder="Search by title" aria-label="Search projects" />
        <Select name="status" defaultValue={filters.status ?? ""} aria-label="Status">
          <option value="">All statuses</option>
          {Object.entries(PROJECT_STATUS).map(([value, meta]) => (
            <option key={value} value={value}>
              {meta.label}
            </option>
          ))}
        </Select>
        <Button type="submit">Filter</Button>
      </form>

      {projects && projects.length > 0 ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-3xl text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Project</th>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Developer</th>
                <th className="px-4 py-3 font-medium">Budget</th>
                <th className="px-4 py-3 font-medium">Proposals</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projects.map((project) => {
                const status = PROJECT_STATUS[project.status];
                return (
                  <tr key={project.id} className="hover:bg-slate-50">
                    <td className="max-w-xs px-5 py-3">
                      <Link
                        href={`/projects/${project.id}`}
                        className="block truncate font-medium text-slate-900 hover:text-brand-700"
                      >
                        {project.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/profile/${project.client?.id}`} className="hover:text-brand-700">
                        {project.client?.full_name ?? "—"}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {project.developer ? (
                        <Link href={`/profile/${project.developer.id}`} className="hover:text-brand-700">
                          {project.developer.full_name}
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatRange(project.budget_min, project.budget_max, project.currency)}
                    </td>
                    <td className="px-4 py-3">{project.proposals_count}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                      {formatDate(project.created_at)}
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
          <EmptyState title="No projects match these filters" />
        </div>
      )}
    </div>
  );
}
