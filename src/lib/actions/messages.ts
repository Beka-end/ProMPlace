"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { fieldErrors, messageSchema } from "@/lib/validation";
import { guardMessage, inspectMessage, type ViolationReason } from "@/lib/guard/contact-filter";
import { failure, humanizeDbError, success, type ActionState } from "./types";

/**
 * Sends a chat message.
 *
 * The message is checked here and again inside public.send_message(), which is
 * the only path that can write to the messages table.  When either layer
 * matches, the message is NOT stored and NOT delivered: a violation row is
 * written instead and the sender is told exactly what to remove.
 */
export async function sendMessageAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.profile.is_blocked) {
    return failure("Your account is blocked, so you cannot send messages.");
  }

  const parsed = messageSchema.safeParse({
    conversationId: formData.get("conversationId"),
    body: formData.get("body"),
  });
  if (!parsed.success) return failure("Write a message first.", fieldErrors(parsed.error));

  const supabase = await createClient();

  const local = inspectMessage(parsed.data.body);
  if (local.blocked) {
    // record_violation() only does the moderation bookkeeping — it has no code
    // path that could deliver the message, so a rule this layer catches but the
    // SQL guard does not can never slip through.
    const { data } = await supabase.rpc("record_violation", {
      p_conversation_id: parsed.data.conversationId,
      p_content: parsed.data.body,
      p_reasons: local.reasons,
    });
    const result = (data ?? {}) as { violation_count?: number; user_blocked?: boolean };

    revalidatePath(`/messages/${parsed.data.conversationId}`);
    return {
      ok: false,
      message: guardMessage(local.reasons),
      data: {
        blocked: true,
        reasons: local.reasons,
        violationCount: result.violation_count ?? null,
        userBlocked: result.user_blocked ?? false,
      },
    };
  }

  const { data, error } = await supabase.rpc("send_message", {
    p_conversation_id: parsed.data.conversationId,
    p_body: parsed.data.body,
  });

  if (error) return failure(humanizeDbError(error));

  const result = (data ?? {}) as {
    ok?: boolean;
    blocked?: boolean;
    reasons?: ViolationReason[];
    violation_count?: number;
    user_blocked?: boolean;
    message?: {
      id: string;
      conversation_id: string;
      sender_id: string;
      body: string;
      created_at: string;
    };
  };

  revalidatePath(`/messages/${parsed.data.conversationId}`);

  // The database guard caught something the local one did not: still blocked.
  if (result.blocked) {
    const reasons = result.reasons ?? [];
    return {
      ok: false,
      message: guardMessage(reasons),
      data: {
        blocked: true,
        reasons,
        violationCount: result.violation_count ?? null,
        userBlocked: result.user_blocked ?? false,
      },
    };
  }

  // The delivered row is returned so the chat can show it immediately, even
  // where the realtime channel is not available.
  return success(undefined, { blocked: false, message: result.message ?? null });
}

export async function markConversationReadAction(conversationId: string): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  await supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId });
}
