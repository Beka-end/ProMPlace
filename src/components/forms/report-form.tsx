"use client";

import { useActionState } from "react";
import { reportUserAction } from "@/lib/actions/reports";
import { IDLE } from "@/lib/actions/types";
import { Field, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { REPORT_REASONS } from "@/lib/constants";

export function ReportForm({
  reportedUserId,
  projectId,
}: {
  reportedUserId: string;
  projectId: string | null;
}) {
  const [state, formAction] = useActionState(reportUserAction, IDLE);

  if (state.ok) {
    return (
      <div className="space-y-4">
        <Alert tone="success" title="Report submitted">
          {state.message}
        </Alert>
        <ButtonLink href="/dashboard" variant="outline">
          Back to dashboard
        </ButtonLink>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="reportedUserId" value={reportedUserId} />
      {projectId ? <input type="hidden" name="projectId" value={projectId} /> : null}

      {state.message ? <Alert tone="danger">{state.message}</Alert> : null}

      <Field label="Reason" htmlFor="reason" required error={state.fieldErrors?.reason}>
        <Select id="reason" name="reason" defaultValue="commission_bypass" required>
          {REPORT_REASONS.map((reason) => (
            <option key={reason.value} value={reason.value}>
              {reason.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label="What happened?"
        htmlFor="description"
        required
        hint="At least 10 characters. Include dates and what was said."
        error={state.fieldErrors?.description}
      >
        <Textarea id="description" name="description" rows={6} minLength={10} required />
      </Field>

      <SubmitButton className="w-full">Submit report</SubmitButton>
    </form>
  );
}
