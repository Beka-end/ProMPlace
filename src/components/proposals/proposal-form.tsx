"use client";

import { useActionState } from "react";
import { ShieldAlert } from "lucide-react";
import { submitProposalAction } from "@/lib/actions/proposals";
import { IDLE } from "@/lib/actions/types";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { formatMoney } from "@/lib/utils";
import { DEFAULT_PLATFORM_FEE_PERCENTAGE } from "@/lib/constants";
import { useState } from "react";

export function ProposalForm({
  projectId,
  currency,
  suggestedAmount,
  platformFee = DEFAULT_PLATFORM_FEE_PERCENTAGE,
}: {
  projectId: string;
  currency: string;
  suggestedAmount: number;
  platformFee?: number;
}) {
  const [state, formAction] = useActionState(submitProposalAction, IDLE);
  const [bid, setBid] = useState(suggestedAmount);

  const fee = Math.round((bid * platformFee) / 100 * 100) / 100;
  const net = Math.max(0, bid - fee);

  if (state.ok) {
    return (
      <Alert tone="success" title="Proposal sent">
        {state.message} You can follow the conversation in Messages.
      </Alert>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="projectId" value={projectId} />

      {state.message ? <Alert tone="danger">{state.message}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Your price (${currency})`} htmlFor="bidAmount" required error={state.fieldErrors?.bidAmount}>
          <Input
            id="bidAmount"
            name="bidAmount"
            type="number"
            min={1}
            step="1"
            value={bid}
            onChange={(event) => setBid(Number(event.target.value) || 0)}
            required
          />
        </Field>

        <Field
          label="Delivery time (days)"
          htmlFor="deliveryDays"
          required
          error={state.fieldErrors?.deliveryDays}
        >
          <Input id="deliveryDays" name="deliveryDays" type="number" min={1} max={3650} defaultValue={14} required />
        </Field>
      </div>

      <div className="rounded-xl bg-slate-50 p-4 text-sm">
        <div className="flex items-center justify-between text-slate-600">
          <span>Your bid</span>
          <span className="font-medium text-slate-900">{formatMoney(bid, currency)}</span>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-slate-600">
          <span>Platform commission ({platformFee}%)</span>
          <span>−{formatMoney(fee, currency)}</span>
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
          <span>You receive</span>
          <span>{formatMoney(net, currency)}</span>
        </div>
      </div>

      <Field
        label="Cover letter"
        htmlFor="coverLetter"
        required
        hint="How you would approach it, and why you. 20 characters minimum."
        error={state.fieldErrors?.coverLetter}
      >
        <Textarea
          id="coverLetter"
          name="coverLetter"
          rows={7}
          minLength={20}
          placeholder="I have built two similar dashboards. My plan would be…"
          required
        />
      </Field>

      <p className="flex items-start gap-2 text-xs text-slate-500">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-500" />
        Do not include phone numbers, e-mail addresses, messenger handles or payment details —
        proposals containing them are rejected automatically.
      </p>

      <SubmitButton size="lg" className="w-full">
        Send proposal
      </SubmitButton>
    </form>
  );
}
