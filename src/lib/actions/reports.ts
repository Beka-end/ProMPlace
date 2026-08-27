"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { fieldErrors, reportSchema } from "@/lib/validation";
import { failure, humanizeDbError, success, type ActionState } from "./types";

export async function reportUserAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const parsed = reportSchema.safeParse({
    reportedUserId: formData.get("reportedUserId"),
    projectId: (formData.get("projectId") as string) || null,
    reason: formData.get("reason"),
    description: formData.get("description"),
  });
  if (!parsed.success) return failure("Please check the form.", fieldErrors(parsed.error));

  if (parsed.data.reportedUserId === user.id) return failure("You cannot report yourself.");

  const supabase = await createClient();
  const { error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    reported_user_id: parsed.data.reportedUserId,
    project_id: parsed.data.projectId ?? null,
    reason: parsed.data.reason,
    description: parsed.data.description,
    is_automatic: false,
  });

  if (error) return failure(humanizeDbError(error));

  revalidatePath("/admin/reports");
  return success("Thank you. Our moderators will look into it.");
}
