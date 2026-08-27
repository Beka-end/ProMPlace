"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { EXPERIENCE_LEVELS } from "@/lib/constants";

export interface FilterCategory {
  id: string;
  name: string;
}

export function ProjectFilters({ categories }: { categories: FilterCategory[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function apply(formData: FormData) {
    const next = new URLSearchParams();
    for (const key of ["q", "category", "level", "minBudget", "maxBudget", "sort"]) {
      const value = String(formData.get(key) ?? "").trim();
      if (value) next.set(key, value);
    }
    startTransition(() => router.push(`/projects?${next.toString()}`));
  }

  const hasFilters = ["q", "category", "level", "minBudget", "maxBudget"].some((key) =>
    params.get(key),
  );

  return (
    <form action={apply} className="card p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <SlidersHorizontal className="size-4 text-slate-400" />
        Filters
        {hasFilters ? (
          <button
            type="button"
            onClick={() => startTransition(() => router.push("/projects"))}
            className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-600"
          >
            <X className="size-3" />
            Clear
          </button>
        ) : null}
      </div>

      <div className="mt-4 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
          <Input
            name="q"
            defaultValue={params.get("q") ?? ""}
            placeholder="Search projects"
            className="pl-9"
            aria-label="Search projects"
          />
        </div>

        <Select name="category" defaultValue={params.get("category") ?? ""} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>

        <Select name="level" defaultValue={params.get("level") ?? ""} aria-label="Experience level">
          <option value="">Any experience level</option>
          {EXPERIENCE_LEVELS.map((level) => (
            <option key={level.value} value={level.value}>
              {level.label}
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-2 gap-2">
          <Input
            name="minBudget"
            type="number"
            min={0}
            defaultValue={params.get("minBudget") ?? ""}
            placeholder="Min $"
            aria-label="Minimum budget"
          />
          <Input
            name="maxBudget"
            type="number"
            min={0}
            defaultValue={params.get("maxBudget") ?? ""}
            placeholder="Max $"
            aria-label="Maximum budget"
          />
        </div>

        <Select name="sort" defaultValue={params.get("sort") ?? "newest"} aria-label="Sort by">
          <option value="newest">Newest first</option>
          <option value="budget_desc">Highest budget</option>
          <option value="budget_asc">Lowest budget</option>
          <option value="proposals_asc">Fewest proposals</option>
        </Select>

        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Applying…" : "Apply filters"}
        </Button>
      </div>
    </form>
  );
}
