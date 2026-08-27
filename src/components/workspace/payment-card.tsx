import { CreditCard, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PAYMENT_STATUS } from "@/lib/constants";
import { formatMoney } from "@/lib/utils";
import type { Tables } from "@/lib/database.types";

/**
 * Payments are deliberately not wired to a provider in this MVP.  The amounts
 * below come from real database columns (project_amount, platform_fee_amount,
 * developer_amount, payment_status) so the future
 * client → provider → commission + payout flow only needs the provider itself.
 */
export function PaymentCard({ workspace }: { workspace: Tables<"workspaces"> }) {
  const status = PAYMENT_STATUS[workspace.payment_status];

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Payment</p>
        <Badge className={status.className}>{status.label}</Badge>
      </div>

      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <dt className="text-slate-500">Project amount</dt>
          <dd className="font-semibold text-slate-900">
            {formatMoney(workspace.project_amount, workspace.currency)}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-slate-500">
            Platform commission ({Number(workspace.platform_fee_percentage)}%)
          </dt>
          <dd className="text-slate-600">
            −{formatMoney(workspace.platform_fee_amount, workspace.currency)}
          </dd>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 pt-2">
          <dt className="text-slate-500">Developer receives</dt>
          <dd className="font-semibold text-slate-900">
            {formatMoney(workspace.developer_amount, workspace.currency)}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        disabled
        title="Payments are not part of this MVP yet"
        className="mt-5 inline-flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-slate-200 px-4 py-2.5 text-sm font-medium text-slate-500"
      >
        <CreditCard className="size-4" />
        Payment coming soon
      </button>

      <p className="mt-3 flex items-start gap-2 text-xs text-slate-500">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Online payments are not enabled yet. When they are, the client pays the platform, the
        commission is retained and the rest is paid out to the developer.
      </p>
    </div>
  );
}
