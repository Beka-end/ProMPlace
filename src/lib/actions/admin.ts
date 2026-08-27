"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { Enums } from "@/lib/database.types";
import { failure, humanizeDbError, success, type ActionState } from "./types";

export async function blockUserAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  const supabase = await createClient();
  await supabase.rpc("admin_block_user", { p_user_id: userId, p_reason: reason });
  revalidatePath("/admin/users");
  revalidatePath("/admin");
}

export async function unblockUserAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const reset = formData.get("resetViolations") === "on";
  const supabase = await createClient();
  await supabase.rpc("admin_unblock_user", { p_user_id: userId, p_reset_violations: reset });
  revalidatePath("/admin/users");
  revalidatePath("/admin");
}

export async function resolveReportAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const reportId = String(formData.get("reportId") ?? "");
  const status = String(formData.get("status") ?? "resolved") as Enums<"report_status">;
  const note = String(formData.get("note") ?? "");
  const supabase = await createClient();
  await supabase.rpc("admin_resolve_report", {
    p_report_id: reportId,
    p_status: status,
    p_note: note,
  });
  revalidatePath("/admin/reports");
  revalidatePath("/admin");
}

export async function updatePlatformFeeAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const value = Number(formData.get("platformFee"));
  if (!Number.isFinite(value) || value < 0 || value > 50) {
    return failure("The commission must be between 0 and 50 percent.");
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("app_settings")
    .update({ value: Math.round(value) })
    .eq("key", "platform_fee_percentage");

  if (error) return failure(humanizeDbError(error));
  revalidatePath("/admin");
  return success("Commission updated. It applies to deals accepted from now on.");
}
