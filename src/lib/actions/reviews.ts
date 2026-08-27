"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { fieldErrors, reviewSchema } from "@/lib/validation";
import { inspectMessage, guardMessage } from "@/lib/guard/contact-filter";
import { failure, humanizeDbError, success, type ActionState } from "./types";

export async function leaveReviewAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireUser();
  const parsed = reviewSchema.safeParse({
    workspaceId: formData.get("workspaceId"),
    rating: formData.get("rating"),
    comment: formData.get("comment"),
  });
  if (!parsed.success) return failure("Please check the form.", fieldErrors(parsed.error));

  // Reviews are public, so they get the same treatment as any other free text.
  const guard = inspectMessage(parsed.data.comment ?? "");
  if (guard.blocked) return failure(guardMessage(guard.reasons), { comment: guardMessage(guard.reasons) });

  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_review", {
    p_workspace_id: parsed.data.workspaceId,
    p_rating: parsed.data.rating,
    p_comment: parsed.data.comment || "",
  });

  if (error) return failure(humanizeDbError(error));

  revalidatePath(`/workspace/${parsed.data.workspaceId}`);
  return success("Thanks for the review.");
}
