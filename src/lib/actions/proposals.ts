"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireRole, requireUser } from "@/lib/auth";
import { fieldErrors, proposalSchema } from "@/lib/validation";
import { inspectMessage, guardMessage } from "@/lib/guard/contact-filter";
import { failure, humanizeDbError, success, type ActionState } from "./types";

export async function submitProposalAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireRole("developer");
  if (user.profile.is_blocked) return failure("Your account is blocked.");

  const parsed = proposalSchema.safeParse({
    projectId: formData.get("projectId"),
    coverLetter: formData.get("coverLetter"),
    bidAmount: formData.get("bidAmount"),
    deliveryDays: formData.get("deliveryDays"),
  });
  if (!parsed.success) return failure("Please check the form.", fieldErrors(parsed.error));

  // Same guard as the chat — a cover letter is just another message.
  const guard = inspectMessage(parsed.data.coverLetter);
  if (guard.blocked) {
    return failure(guardMessage(guard.reasons), { coverLetter: guardMessage(guard.reasons) });
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_proposal", {
    p_project_id: parsed.data.projectId,
    p_cover_letter: parsed.data.coverLetter,
    p_bid_amount: parsed.data.bidAmount,
    p_delivery_days: parsed.data.deliveryDays,
  });

  if (error) return failure(humanizeDbError(error));

  revalidatePath(`/projects/${parsed.data.projectId}`);
  revalidatePath("/proposals");
  return success("Your proposal was sent. The client can now reply in the chat.");
}

export async function withdrawProposalAction(formData: FormData): Promise<void> {
  const user = await requireRole("developer");
  const proposalId = String(formData.get("proposalId") ?? "");
  const supabase = await createClient();
  await supabase
    .from("proposals")
    .update({ status: "withdrawn" })
    .eq("id", proposalId)
    .eq("developer_id", user.id)
    .eq("status", "pending");
  revalidatePath("/proposals");
}

export async function acceptProposalAction(formData: FormData): Promise<void> {
  await requireRole("client");
  const proposalId = String(formData.get("proposalId") ?? "");
  const supabase = await createClient();

  const { data: workspaceId, error } = await supabase.rpc("accept_proposal", {
    p_proposal_id: proposalId,
  });

  if (error) {
    const projectId = String(formData.get("projectId") ?? "");
    redirect(`/projects/${projectId}?error=${encodeURIComponent(humanizeDbError(error))}`);
  }

  revalidatePath("/dashboard");
  revalidatePath("/projects");
  redirect(`/workspace/${workspaceId}`);
}

export async function rejectProposalAction(formData: FormData): Promise<void> {
  await requireRole("client");
  const proposalId = String(formData.get("proposalId") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const supabase = await createClient();
  await supabase.rpc("reject_proposal", { p_proposal_id: proposalId });
  revalidatePath(`/projects/${projectId}`);
}

/** Opens (or finds) the chat thread between a client and a developer. */
export async function openConversationAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const developerId = String(formData.get("developerId") ?? "") || user.id;
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("ensure_conversation", {
    p_project_id: projectId,
    p_developer_id: developerId,
  });

  if (error || !data) redirect("/messages");
  redirect(`/messages/${data}`);
}
