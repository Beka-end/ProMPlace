"use client";

import { useActionState, useState } from "react";
import { Star } from "lucide-react";
import { leaveReviewAction } from "@/lib/actions/reviews";
import { IDLE } from "@/lib/actions/types";
import { Field, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export function ReviewForm({
  workspaceId,
  revieweeName,
}: {
  workspaceId: string;
  revieweeName: string;
}) {
  const [state, formAction] = useActionState(leaveReviewAction, IDLE);
  const [rating, setRating] = useState(5);

  if (state.ok) {
    return <Alert tone="success">{state.message}</Alert>;
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="rating" value={rating} />

      {state.message ? <Alert tone="danger">{state.message}</Alert> : null}

      <div>
        <p className="field-label">How was working with {revieweeName}?</p>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRating(value)}
              aria-label={`${value} star${value > 1 ? "s" : ""}`}
              aria-pressed={rating === value}
              className="rounded p-0.5"
            >
              <Star
                className={cn(
                  "size-7 transition-colors",
                  value <= rating ? "fill-amber-400 text-amber-400" : "text-slate-300",
                )}
              />
            </button>
          ))}
        </div>
      </div>

      <Field label="Comment" htmlFor="review-comment" error={state.fieldErrors?.comment}>
        <Textarea
          id="review-comment"
          name="comment"
          rows={4}
          placeholder="What went well, what could have gone better."
        />
      </Field>

      <SubmitButton>Publish review</SubmitButton>
    </form>
  );
}
