"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, loginSchema, registerSchema } from "@/lib/validation";
import { failure, type ActionState } from "./types";

export async function registerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    role: formData.get("role"),
  });
  if (!parsed.success) return failure("Please check the form.", fieldErrors(parsed.error));

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      // The database trigger reads this metadata to create the profile with
      // the right role.  'admin' is rejected there, it cannot be requested.
      data: { full_name: parsed.data.fullName, role: parsed.data.role },
    },
  });

  if (error) {
    if (/already registered|already exists/i.test(error.message)) {
      return failure("An account with this e-mail already exists. Try signing in instead.");
    }
    return failure(error.message);
  }

  // With e-mail confirmation switched off (the default for a local project)
  // sign-up already returns a session, so go straight to the dashboard.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: true,
      message: "Check your inbox to confirm your e-mail, then sign in.",
    };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return failure("Please check the form.", fieldErrors(parsed.error));

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) return failure("Wrong e-mail or password.");

  const next = String(formData.get("next") ?? "").trim();
  const target = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  revalidatePath("/", "layout");
  redirect(target);
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}
