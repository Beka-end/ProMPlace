"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { fieldErrors, profileSchema } from "@/lib/validation";
import { inspectMessage, guardMessage } from "@/lib/guard/contact-filter";
import { failure, humanizeDbError, success, type ActionState } from "./types";

export async function updateProfileAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();

  const parsed = profileSchema.safeParse({
    fullName: formData.get("fullName"),
    headline: formData.get("headline"),
    bio: formData.get("bio"),
    country: formData.get("country"),
    city: formData.get("city"),
    skills: formData.getAll("skills").map(String).filter(Boolean),
    hourlyRate: formData.get("hourlyRate") || null,
    experienceLevel: (formData.get("experienceLevel") as string) || null,
    portfolioUrl: formData.get("portfolioUrl"),
    githubUrl: formData.get("githubUrl"),
    websiteUrl: formData.get("websiteUrl"),
    available: formData.get("available") === "on",
  });
  if (!parsed.success) return failure("Please check the form.", fieldErrors(parsed.error));

  // A public profile is a broadcast channel too — no contact details in it.
  const guard = inspectMessage(`${parsed.data.headline ?? ""}\n${parsed.data.bio ?? ""}`);
  if (guard.blocked) return failure(guardMessage(guard.reasons), { bio: guardMessage(guard.reasons) });

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      headline: parsed.data.headline || null,
      bio: parsed.data.bio || null,
      country: parsed.data.country || null,
      city: parsed.data.city || null,
      skills: parsed.data.skills,
      hourly_rate: parsed.data.hourlyRate ?? null,
      experience_level: parsed.data.experienceLevel ?? null,
      portfolio_url: parsed.data.portfolioUrl || null,
      github_url: parsed.data.githubUrl || null,
      website_url: parsed.data.websiteUrl || null,
      available: parsed.data.available,
    })
    .eq("id", user.id);

  if (error) return failure(humanizeDbError(error));

  revalidatePath("/settings");
  revalidatePath(`/profile/${user.id}`);
  revalidatePath("/", "layout");
  return success("Profile saved.");
}
