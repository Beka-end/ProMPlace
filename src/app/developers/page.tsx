import type { Metadata } from "next";
import Link from "next/link";
import { Search, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/ui/avatar";
import { SkillTag } from "@/components/ui/badge";
import { Stars } from "@/components/ui/stars";
import { Input, Select } from "@/components/ui/field";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { EXPERIENCE_LEVELS } from "@/lib/constants";
import { formatMoney, truncate } from "@/lib/utils";

export const metadata: Metadata = { title: "Find developers" };

export default async function DevelopersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; skill?: string; level?: string; sort?: string }>;
}) {
  const filters = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("profiles")
    .select("*")
    .eq("role", "developer")
    .eq("is_blocked", false);

  if (filters.q) {
    const term = filters.q.replace(/[%,()]/g, " ").trim();
    if (term) query = query.or(`full_name.ilike.%${term}%,headline.ilike.%${term}%`);
  }
  if (filters.skill) query = query.contains("skills", [filters.skill]);
  if (filters.level) {
    query = query.eq("experience_level", filters.level as "junior" | "middle" | "senior");
  }

  switch (filters.sort) {
    case "rate_asc":
      query = query.order("hourly_rate", { ascending: true, nullsFirst: false });
      break;
    case "rate_desc":
      query = query.order("hourly_rate", { ascending: false, nullsFirst: false });
      break;
    case "projects":
      query = query.order("completed_projects", { ascending: false });
      break;
    default:
      query = query.order("rating", { ascending: false }).order("reviews_count", { ascending: false });
  }

  const { data: developers } = await query.limit(48);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Find developers</h1>
      <p className="mt-1.5 text-sm text-slate-500">
        {developers?.length ?? 0} developers available for new projects.
      </p>

      <form className="card mt-6 grid gap-3 p-4 sm:grid-cols-[1fr_180px_180px_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
          <Input
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder="Search by name or headline"
            className="pl-9"
            aria-label="Search developers"
          />
        </div>
        <Select name="level" defaultValue={filters.level ?? ""} aria-label="Experience level">
          <option value="">Any level</option>
          {EXPERIENCE_LEVELS.map((level) => (
            <option key={level.value} value={level.value}>
              {level.label}
            </option>
          ))}
        </Select>
        <Select name="sort" defaultValue={filters.sort ?? "rating"} aria-label="Sort">
          <option value="rating">Top rated</option>
          <option value="projects">Most projects</option>
          <option value="rate_asc">Lowest rate</option>
          <option value="rate_desc">Highest rate</option>
        </Select>
        <Button type="submit">Search</Button>
      </form>

      {developers && developers.length > 0 ? (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {developers.map((developer) => (
            <li key={developer.id} className="card p-5 transition-shadow hover:shadow-md">
              <Link href={`/profile/${developer.id}`} className="flex items-center gap-3">
                <Avatar name={developer.full_name} url={developer.avatar_url} size="lg" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{developer.full_name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {[developer.city, developer.country].filter(Boolean).join(", ") || "—"}
                  </p>
                  <div className="mt-1">
                    <Stars value={developer.rating} showValue count={developer.reviews_count} />
                  </div>
                </div>
              </Link>

              <p className="mt-3 line-clamp-2 text-sm text-slate-600">
                {truncate(developer.headline ?? developer.bio, 110)}
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {developer.skills.slice(0, 4).map((skill) => (
                  <SkillTag key={skill}>{skill}</SkillTag>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                <span className="text-slate-500">
                  {developer.completed_projects} projects
                </span>
                {developer.hourly_rate ? (
                  <span className="font-semibold text-slate-900">
                    {formatMoney(developer.hourly_rate)}/h
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card mt-6">
          <EmptyState
            icon={<Users className="size-10" />}
            title="No developers match this search"
            description="Try a different skill or clear the filters."
            action={
              <ButtonLink href="/developers" variant="outline">
                Clear filters
              </ButtonLink>
            }
          />
        </div>
      )}
    </div>
  );
}
