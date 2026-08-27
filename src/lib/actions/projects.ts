"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireRole, requireUser } from "@/lib/auth";
import { fieldErrors, projectSchema } from "@/lib/validation";
import { inspectMessage } from "@/lib/guard/contact-filter";
import { failure, humanizeDbError, success, type ActionState } from "./types";

function readProjectForm(formData: FormData) {
  return {
    title: formData.get("title"),
    description: formData.get("description"),
    categoryId: (formData.get("categoryId") as string) || null,
    skills: formData.getAll("skills").map(String).filter(Boolean),
    budgetMin: formData.get("budgetMin"),
    budgetMax: formData.get("budgetMax"),
    currency: formData.get("currency") || "USD",
    projectType: formData.get("projectType") || "fixed",
    experienceLevel: (formData.get("experienceLevel") as string) || null,
    deadline: (formData.get("deadline") as string) || null,
    durationDays: (formData.get("durationDays") as string) || null,
    status: formData.get("status") === "draft" ? "draft" : "open",
  };
}

/**
 * A project brief is public, so it goes through the same contact guard as the
 * chat: a client must not publish "call me on WhatsApp" as the brief.
 */
function guardBrief(title: string, description: string): string | null {
  const result = inspectMessage(`${title}\n${description}`);
  if (!result.blocked) return null;
  return `Remove ${result.reasons.map((r) => r.replace("_", " ")).join(", ")} from the brief. All communication happens inside DevMarket.`;
}

export async function createProjectAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireRole("client", "/projects/new");
  if (user.profile.is_blocked) return failure("Your account is blocked.");

  const parsed = projectSchema.safeParse(readProjectForm(formData));
  if (!parsed.success) return failure("Please check the form.", fieldErrors(parsed.error));

  const guard = guardBrief(parsed.data.title, parsed.data.description);
  if (guard) return failure(guard, { description: guard });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .insert({
      client_id: user.id,
      title: parsed.data.title,
      description: parsed.data.description,
      category_id: parsed.data.categoryId ?? null,
      skills: parsed.data.skills,
      budget_min: parsed.data.budgetMin,
      budget_max: parsed.data.budgetMax,
      currency: parsed.data.currency,
      project_type: parsed.data.projectType,
      experience_level: parsed.data.experienceLevel ?? null,
      deadline: parsed.data.deadline ?? null,
      duration_days: parsed.data.durationDays ?? null,
      status: parsed.data.status,
    })
    .select("id")
    .single();

  if (error) return failure(humanizeDbError(error));

  revalidatePath("/projects");
  revalidatePath("/dashboard");
  redirect(`/projects/${data.id}`);
}

export async function updateProjectAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireRole("client");
  const projectId = String(formData.get("projectId") ?? "");
  if (!projectId) return failure("Missing project.");

  const parsed = projectSchema.safeParse(readProjectForm(formData));
  if (!parsed.success) return failure("Please check the form.", fieldErrors(parsed.error));

  const guard = guardBrief(parsed.data.title, parsed.data.description);
  if (guard) return failure(guard, { description: guard });

  const supabase = await createClient();
  const { error } = await supabase
    .from("projects")
    .update({
      title: parsed.data.title,
      description: parsed.data.description,
      category_id: parsed.data.categoryId ?? null,
      skills: parsed.data.skills,
      budget_min: parsed.data.budgetMin,
      budget_max: parsed.data.budgetMax,
      currency: parsed.data.currency,
      project_type: parsed.data.projectType,
      experience_level: parsed.data.experienceLevel ?? null,
      deadline: parsed.data.deadline ?? null,
      duration_days: parsed.data.durationDays ?? null,
      status: parsed.data.status,
    })
    .eq("id", projectId)
    .eq("client_id", user.id);

  if (error) return failure(humanizeDbError(error));

  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/projects");
  redirect(`/projects/${projectId}`);
}

export async function deleteProjectAction(formData: FormData): Promise<void> {
  const user = await requireRole("client");
  const projectId = String(formData.get("projectId") ?? "");
  const supabase = await createClient();
  await supabase.from("projects").delete().eq("id", projectId).eq("client_id", user.id);
  revalidatePath("/projects");
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

/** Closes a project so it stops collecting proposals. */
export async function cancelProjectAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const supabase = await createClient();
  await supabase
    .from("projects")
    .update({ status: "cancelled" })
    .eq("id", projectId)
    .eq("client_id", user.id);
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/dashboard");
}

export async function incrementProjectViews(projectId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("views_count").eq("id", projectId).single();
  if (!data) return failure("Not found");
  await supabase
    .from("projects")
    .update({ views_count: (data.views_count ?? 0) + 1 })
    .eq("id", projectId);
  return success();
}
