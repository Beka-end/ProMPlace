"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createProjectAction, updateProjectAction } from "@/lib/actions/projects";
import { IDLE } from "@/lib/actions/types";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { SkillsInput } from "./skills-input";
import { CURRENCIES, EXPERIENCE_LEVELS } from "@/lib/constants";
import type { Tables } from "@/lib/database.types";

export function ProjectForm({
  categories,
  project,
}: {
  categories: Array<{ id: string; name: string }>;
  project?: Tables<"projects">;
}) {
  const isEdit = Boolean(project);
  const [state, formAction] = useActionState(
    isEdit ? updateProjectAction : createProjectAction,
    IDLE,
  );

  return (
    <form action={formAction} className="space-y-6">
      {project ? <input type="hidden" name="projectId" value={project.id} /> : null}

      {state.message && !state.ok ? <Alert tone="danger">{state.message}</Alert> : null}

      <div className="card p-6">
        <h2 className="text-sm font-semibold text-slate-900">What needs to be built</h2>

        <div className="mt-5 space-y-5">
          <Field
            label="Project title"
            htmlFor="title"
            required
            hint="Say what the result is, not just the technology. 8–140 characters."
            error={state.fieldErrors?.title}
          >
            <Input
              id="title"
              name="title"
              defaultValue={project?.title}
              placeholder="B2B logistics dashboard with real-time shipment tracking"
              minLength={8}
              maxLength={140}
              required
            />
          </Field>

          <Field
            label="Description"
            htmlFor="description"
            required
            hint="What exists today, what you need, and how you will judge that it is done."
            error={state.fieldErrors?.description}
          >
            <Textarea
              id="description"
              name="description"
              defaultValue={project?.description}
              rows={9}
              minLength={30}
              placeholder="We currently track shipments in spreadsheets…"
              required
            />
          </Field>

          <Field label="Category" htmlFor="categoryId" error={state.fieldErrors?.categoryId}>
            <Select id="categoryId" name="categoryId" defaultValue={project?.category_id ?? ""}>
              <option value="">Choose a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Skills required"
            hint="Up to 15. Developers filter projects by these."
            error={state.fieldErrors?.skills}
          >
            <SkillsInput defaultValue={project?.skills ?? []} />
          </Field>
        </div>
      </div>

      <div className="card p-6">
        <h2 className="text-sm font-semibold text-slate-900">Budget and timing</h2>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field label="Budget from" htmlFor="budgetMin" required error={state.fieldErrors?.budgetMin}>
            <Input
              id="budgetMin"
              name="budgetMin"
              type="number"
              min={0}
              step="1"
              defaultValue={project?.budget_min ?? 500}
              required
            />
          </Field>

          <Field label="Budget to" htmlFor="budgetMax" required error={state.fieldErrors?.budgetMax}>
            <Input
              id="budgetMax"
              name="budgetMax"
              type="number"
              min={0}
              step="1"
              defaultValue={project?.budget_max ?? 2000}
              required
            />
          </Field>

          <Field label="Currency" htmlFor="currency">
            <Select id="currency" name="currency" defaultValue={project?.currency ?? "USD"}>
              {CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Pricing" htmlFor="projectType">
            <Select id="projectType" name="projectType" defaultValue={project?.project_type ?? "fixed"}>
              <option value="fixed">Fixed price</option>
              <option value="hourly">Hourly</option>
            </Select>
          </Field>

          <Field label="Experience level" htmlFor="experienceLevel">
            <Select
              id="experienceLevel"
              name="experienceLevel"
              defaultValue={project?.experience_level ?? ""}
            >
              <option value="">Any level</option>
              {EXPERIENCE_LEVELS.map((level) => (
                <option key={level.value} value={level.value}>
                  {level.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Expected duration (days)" htmlFor="durationDays">
            <Input
              id="durationDays"
              name="durationDays"
              type="number"
              min={1}
              max={3650}
              defaultValue={project?.duration_days ?? ""}
              placeholder="30"
            />
          </Field>

          <Field
            label="Deadline"
            htmlFor="deadline"
            className="sm:col-span-2"
            hint="Optional. Shown to developers when they estimate the work."
          >
            <Input id="deadline" name="deadline" type="date" defaultValue={project?.deadline ?? ""} />
          </Field>
        </div>
      </div>

      <div className="card flex flex-wrap items-center gap-3 p-6">
        <Field label="Publish as" htmlFor="status" className="min-w-48">
          <Select id="status" name="status" defaultValue={project?.status === "draft" ? "draft" : "open"}>
            <option value="open">Open — collect proposals</option>
            <option value="draft">Draft — only visible to me</option>
          </Select>
        </Field>

        <div className="ml-auto flex gap-3 pt-6">
          <Link
            href={project ? `/projects/${project.id}` : "/dashboard"}
            className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </Link>
          <SubmitButton size="md">{isEdit ? "Save changes" : "Publish project"}</SubmitButton>
        </div>
      </div>
    </form>
  );
}
