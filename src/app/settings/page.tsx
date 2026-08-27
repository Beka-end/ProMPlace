import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "@/components/forms/profile-form";
import { Alert } from "@/components/ui/alert";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser("/settings");
  const supabase = await createClient();

  const { data: violations } = await supabase
    .from("violations")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Signed in as {user.email} · {user.profile.role} account
          </p>
        </div>
        <Link
          href={`/profile/${user.id}`}
          className="text-sm font-medium text-brand-600 hover:text-brand-700"
        >
          View public profile →
        </Link>
      </div>

      {user.profile.is_blocked ? (
        <Alert tone="danger" title="Your account is blocked" className="mt-6">
          {user.profile.blocked_reason ?? "Contact support for details."}
        </Alert>
      ) : null}

      <div className="mt-8">
        <ProfileForm profile={user.profile} />
      </div>

      {violations && violations.length > 0 ? (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-slate-900">Blocked messages</h2>
          <p className="mt-1 mb-4 text-sm text-slate-500">
            These messages were not delivered because they contained contact or payment details.
            You have {user.profile.violation_count} recorded violations.
          </p>
          <ul className="card divide-y divide-slate-100 overflow-hidden">
            {violations.map((violation) => (
              <li key={violation.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  {violation.reasons.map((reason) => (
                    <span
                      key={reason}
                      className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700"
                    >
                      {reason.replace("_", " ")}
                    </span>
                  ))}
                  <span className="ml-auto text-xs text-slate-400">
                    {formatDateTime(violation.created_at)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-600 italic">“{violation.content}”</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
