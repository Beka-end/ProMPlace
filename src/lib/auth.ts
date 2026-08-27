import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { Tables } from "@/lib/database.types";

export type Profile = Tables<"profiles">;

export interface SessionUser {
  id: string;
  email: string | null;
  profile: Profile;
}

/**
 * The signed-in user together with their profile, or null.
 * Deduplicated per request with React `cache`, so a page that needs it in
 * several places still performs a single round trip.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Without Supabase keys the app still renders — it shows the setup notice
  // in the root layout instead of crashing every page.
  if (!isSupabaseConfigured) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!profile) return null;

  return { id: user.id, email: user.email ?? null, profile };
});

/** Requires a signed-in user; redirects to the login page otherwise. */
export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}

/** Requires a signed-in user with one of the given roles. */
export async function requireRole(
  roles: Profile["role"] | Profile["role"][],
  next?: string,
): Promise<SessionUser> {
  const user = await requireUser(next);
  const allowed = Array.isArray(roles) ? roles : [roles];
  if (!allowed.includes(user.profile.role)) redirect("/dashboard");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  return requireRole("admin", "/admin");
}

export function isBlocked(user: SessionUser | null): boolean {
  return Boolean(user?.profile.is_blocked);
}
