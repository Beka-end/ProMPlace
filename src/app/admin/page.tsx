import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle, Briefcase, CheckCircle2, FileText, MessageSquare, ShieldAlert, TrendingUp, Users,
} from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PlatformFeeForm } from "@/components/admin/platform-fee-form";
import { formatDateTime, formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin overview" };

interface AdminStats {
  users_total: number;
  clients: number;
  developers: number;
  blocked_users: number;
  projects_total: number;
  projects_open: number;
  projects_active: number;
  projects_completed: number;
  proposals_total: number;
  proposals_accepted: number;
  reports_open: number;
  violations_total: number;
  violations_7d: number;
  gmv: number;
  fees_projected: number;
  messages_total: number;
}

export default async function AdminOverviewPage() {
  await requireAdmin();
  const supabase = await createClient();

  const [{ data: raw }, { data: fee }, { data: violations }] = await Promise.all([
    supabase.rpc("admin_stats"),
    supabase.from("app_settings").select("value").eq("key", "platform_fee_percentage").maybeSingle(),
    supabase
      .from("violations")
      .select("*, profiles(id, full_name)")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const stats = (raw as unknown as AdminStats | null) ?? null;

  const cards = stats
    ? [
        { icon: Users, label: "Users", value: stats.users_total, hint: `${stats.clients} clients · ${stats.developers} developers` },
        { icon: Briefcase, label: "Projects", value: stats.projects_total, hint: `${stats.projects_open} open · ${stats.projects_active} active` },
        { icon: CheckCircle2, label: "Completed projects", value: stats.projects_completed },
        { icon: FileText, label: "Proposals", value: stats.proposals_total, hint: `${stats.proposals_accepted} accepted` },
        { icon: TrendingUp, label: "Deal volume", value: formatMoney(stats.gmv), hint: `${formatMoney(stats.fees_projected)} in commission` },
        { icon: MessageSquare, label: "Messages", value: stats.messages_total },
        { icon: ShieldAlert, label: "Blocked messages", value: stats.violations_total, hint: `${stats.violations_7d} in the last 7 days` },
        { icon: AlertTriangle, label: "Open reports", value: stats.reports_open, hint: `${stats.blocked_users} users blocked` },
      ]
    : [];

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="card p-5">
            <card.icon className="size-5 text-brand-500" />
            <p className="mt-3 text-2xl font-bold text-slate-900">{card.value}</p>
            <p className="text-xs text-slate-500">{card.label}</p>
            {card.hint ? <p className="mt-1 text-xs text-slate-400">{card.hint}</p> : null}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <p className="text-sm font-semibold text-slate-900">Recently blocked messages</p>
            <p className="mt-0.5 text-xs text-slate-500">
              These were never delivered. Repeated attempts block the account automatically.
            </p>
          </div>

          {violations && violations.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {violations.map((violation) => (
                <li key={violation.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/profile/${violation.user_id}`}
                      className="text-sm font-medium text-slate-900 hover:text-brand-700"
                    >
                      {violation.profiles?.full_name ?? "User"}
                    </Link>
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
                  <p className="mt-1.5 text-sm text-slate-600 italic">“{violation.content}”</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-10 text-center text-sm text-slate-400">
              No blocked messages recorded.
            </p>
          )}
        </section>

        <aside className="space-y-6">
          <div className="card p-5">
            <p className="text-sm font-semibold text-slate-900">Platform commission</p>
            <p className="mt-1 mb-4 text-xs text-slate-500">
              Applied to every deal accepted from now on. Existing workspaces keep their agreed rate.
            </p>
            <PlatformFeeForm current={Number(fee?.value ?? 10)} />
          </div>

          <div className="card p-5">
            <p className="text-sm font-semibold text-slate-900">Payments</p>
            <p className="mt-1 text-xs text-slate-500">
              Online payments are not enabled in this MVP. The database already stores
              project_amount, platform_fee_percentage, platform_fee_amount, developer_amount and
              payment_status for every deal, so connecting a provider is the only missing step.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
