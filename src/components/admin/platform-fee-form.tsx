"use client";

import { useActionState } from "react";
import { updatePlatformFeeAction } from "@/lib/actions/admin";
import { IDLE } from "@/lib/actions/types";
import { Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

export function PlatformFeeForm({ current }: { current: number }) {
  const [state, formAction] = useActionState(updatePlatformFeeAction, IDLE);

  return (
    <form action={formAction} className="space-y-3">
      {state.message ? (
        <Alert tone={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}
      <div className="flex gap-2">
        <Input
          name="platformFee"
          type="number"
          min={0}
          max={50}
          step="1"
          defaultValue={current}
          aria-label="Commission percentage"
        />
        <SubmitButton size="md">Save</SubmitButton>
      </div>
    </form>
  );
}
