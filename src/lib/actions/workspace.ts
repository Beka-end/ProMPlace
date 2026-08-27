"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { fieldErrors, milestoneSchema, taskSchema } from "@/lib/validation";
import type { Enums } from "@/lib/database.types";
import { failure, humanizeDbError, success, type ActionState } from "./types";

export async function updateWorkspaceStatusAction(formData: FormData): Promise<void> {
  await requireUser();
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const status = String(formData.get("status") ?? "") as Enums<"project_status">;
  const supabase = await createClient();
  await supabase.rpc("update_workspace_status", {
    p_workspace_id: workspaceId,
    p_status: status,
  });
  revalidatePath(`/workspace/${workspaceId}`);
  revalidatePath("/dashboard");
}

// ---------------------------------------------------------------- milestones

export async function createMilestoneAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireUser();
  const parsed = milestoneSchema.safeParse({
    workspaceId: formData.get("workspaceId"),
    title: formData.get("title"),
    description: formData.get("description"),
    amount: formData.get("amount") || 0,
    dueDate: (formData.get("dueDate") as string) || null,
  });
  if (!parsed.success) return failure("Please check the form.", fieldErrors(parsed.error));

  const supabase = await createClient();
  const { count } = await supabase
    .from("milestones")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", parsed.data.workspaceId);

  const { error } = await supabase.from("milestones").insert({
    workspace_id: parsed.data.workspaceId,
    title: parsed.data.title,
    description: parsed.data.description || null,
    amount: parsed.data.amount,
    due_date: parsed.data.dueDate ?? null,
    position: (count ?? 0) + 1,
  });

  if (error) return failure(humanizeDbError(error));
  revalidatePath(`/workspace/${parsed.data.workspaceId}`);
  return success("Milestone added.");
}

export async function setMilestoneStatusAction(formData: FormData): Promise<void> {
  await requireUser();
  const milestoneId = String(formData.get("milestoneId") ?? "");
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const status = String(formData.get("status") ?? "") as Enums<"milestone_status">;
  const supabase = await createClient();
  await supabase.rpc("set_milestone_status", { p_milestone_id: milestoneId, p_status: status });
  revalidatePath(`/workspace/${workspaceId}`);
}

export async function deleteMilestoneAction(formData: FormData): Promise<void> {
  await requireUser();
  const milestoneId = String(formData.get("milestoneId") ?? "");
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const supabase = await createClient();
  await supabase.from("milestones").delete().eq("id", milestoneId);
  revalidatePath(`/workspace/${workspaceId}`);
}

// --------------------------------------------------------------------- tasks

export async function createTaskAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const parsed = taskSchema.safeParse({
    workspaceId: formData.get("workspaceId"),
    title: formData.get("title"),
    description: formData.get("description"),
    dueDate: (formData.get("dueDate") as string) || null,
    milestoneId: (formData.get("milestoneId") as string) || null,
  });
  if (!parsed.success) return failure("Please check the form.", fieldErrors(parsed.error));

  const supabase = await createClient();
  const { count } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", parsed.data.workspaceId);

  const { error } = await supabase.from("tasks").insert({
    workspace_id: parsed.data.workspaceId,
    title: parsed.data.title,
    description: parsed.data.description || null,
    due_date: parsed.data.dueDate ?? null,
    milestone_id: parsed.data.milestoneId ?? null,
    created_by: user.id,
    position: (count ?? 0) + 1,
  });

  if (error) return failure(humanizeDbError(error));
  revalidatePath(`/workspace/${parsed.data.workspaceId}`);
  return success("Task added.");
}

export async function setTaskStatusAction(formData: FormData): Promise<void> {
  await requireUser();
  const taskId = String(formData.get("taskId") ?? "");
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const status = String(formData.get("status") ?? "") as Enums<"task_status">;
  const supabase = await createClient();
  await supabase.from("tasks").update({ status }).eq("id", taskId);
  revalidatePath(`/workspace/${workspaceId}`);
}

export async function deleteTaskAction(formData: FormData): Promise<void> {
  await requireUser();
  const taskId = String(formData.get("taskId") ?? "");
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const supabase = await createClient();
  await supabase.from("tasks").delete().eq("id", taskId);
  revalidatePath(`/workspace/${workspaceId}`);
}

// --------------------------------------------------------------------- files

export async function registerFileAction(
  workspaceId: string,
  file: { name: string; path: string; size: number; mimeType: string | null },
): Promise<ActionState> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("project_files").insert({
    workspace_id: workspaceId,
    uploader_id: user.id,
    file_name: file.name,
    storage_path: file.path,
    file_size: file.size,
    mime_type: file.mimeType,
  });
  if (error) return failure(humanizeDbError(error));
  revalidatePath(`/workspace/${workspaceId}`);
  return success("File uploaded.");
}

export async function deleteFileAction(formData: FormData): Promise<void> {
  await requireUser();
  const fileId = String(formData.get("fileId") ?? "");
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const supabase = await createClient();

  const { data: file } = await supabase
    .from("project_files")
    .select("storage_path")
    .eq("id", fileId)
    .single();

  await supabase.from("project_files").delete().eq("id", fileId);
  if (file?.storage_path) {
    await supabase.storage.from("project-files").remove([file.storage_path]);
  }
  revalidatePath(`/workspace/${workspaceId}`);
}
