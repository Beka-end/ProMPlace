import type { Metadata } from "next";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { ProjectCard, type ProjectCardData } from "@/components/projects/project-card";
import { ProjectFilters } from "@/components/projects/project-filters";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Browse projects" };

interface SearchParams {
  q?: string;
  category?: string;
  level?: string;
  minBudget?: string;
  maxBudget?: string;
  sort?: string;
  page?: string;
}

const PAGE_SIZE = 12;

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const filters = await searchParams;
  const supabase = await createClient();
  const user = await getSessionUser();

  const page = Math.max(1, Number(filters.page ?? 1) || 1);
  const from = (page - 1) * PAGE_SIZE;

  let query = supabase
    .from("projects")
    .select("*, categories(name)", { count: "exact" })
    .eq("status", "open");

  if (filters.q) {
    const term = filters.q.replace(/[%,()]/g, " ").trim();
    if (term) query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
  }
  if (filters.category) query = query.eq("category_id", filters.category);
  if (filters.level) query = query.eq("experience_level", filters.level as "junior" | "middle" | "senior");
  if (filters.minBudget) query = query.gte("budget_max", Number(filters.minBudget));
  if (filters.maxBudget) query = query.lte("budget_min", Number(filters.maxBudget));

  switch (filters.sort) {
    case "budget_desc":
      query = query.order("budget_max", { ascending: false });
      break;
    case "budget_asc":
      query = query.order("budget_min", { ascending: true });
      break;
    case "proposals_asc":
      query = query.order("proposals_count", { ascending: true });
      break;
    default:
      query = query.order("created_at", { ascending: false });
  }

  const [{ data: projects, count }, { data: categories }] = await Promise.all([
    query.range(from, from + PAGE_SIZE - 1),
    supabase.from("categories").select("id, name").order("sort_order"),
  ]);

  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function pageHref(target: number) {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value && key !== "page") next.set(key, String(value));
    }
    next.set("page", String(target));
    return `/projects?${next.toString()}`;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Open projects</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {total} {total === 1 ? "project" : "projects"} looking for a developer right now.
          </p>
        </div>
        {user?.profile.role === "client" ? (
          <ButtonLink href="/projects/new">Post a project</ButtonLink>
        ) : null}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[280px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <ProjectFilters categories={categories ?? []} />
        </aside>

        <div>
          {projects && projects.length > 0 ? (
            <>
              <ul className="grid gap-4">
                {(projects as ProjectCardData[]).map((project) => (
                  <li key={project.id}>
                    <ProjectCard project={project} />
                  </li>
                ))}
              </ul>

              {pages > 1 ? (
                <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
                  {page > 1 ? (
                    <ButtonLink href={pageHref(page - 1)} variant="outline" size="sm">
                      Previous
                    </ButtonLink>
                  ) : null}
                  <span className="px-3 text-sm text-slate-500">
                    Page {page} of {pages}
                  </span>
                  {page < pages ? (
                    <ButtonLink href={pageHref(page + 1)} variant="outline" size="sm">
                      Next
                    </ButtonLink>
                  ) : null}
                </nav>
              ) : null}
            </>
          ) : (
            <div className="card">
              <EmptyState
                icon={<Search className="size-10" />}
                title="No projects match these filters"
                description="Try widening the budget range or clearing the search term."
                action={
                  <ButtonLink href="/projects" variant="outline">
                    Clear filters
                  </ButtonLink>
                }
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
