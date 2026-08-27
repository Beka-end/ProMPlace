"use client";

import { useActionState } from "react";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import {
  createMilestoneAction,
  deleteMilestoneAction,
  setMilestoneStatusAction,
} from "@/lib/actions/workspace";
import { IDLE } from "@/lib/actions/types";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { MILESTONE_STATUS } from "@/lib/constants";
import { formatDate, formatMoney } from "@/lib/utils";
import type { Tables } from "@/lib/database.types";

export function MilestonesPanel({
  workspaceId,
  milestones,
  currency,
  role,
}: {
  workspaceId: string;
  milestones: Tables<"milestones">[];
  currency: string;
  role: "client" | "developer" | "admin";
}) {
  const [state, formAction] = useActionState(createMilestoneAction, IDLE);
  const isClient = role === "client";
  const isDeveloper = role === "developer";

  const total = milestones.reduce((sum, milestone) => sum + Number(milestone.amount), 0);
  const approved = milestones
    .filter((milestone) => milestone.status === "approved")
    .reduce((sum, milestone) => sum + Number(milestone.amount), 0);

  return (
    <div className="space-y-6">
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Milestone plan</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {milestones.filter((m) => m.status === "approved").length} of {milestones.length}{" "}
              approved · {formatMoney(approved, currency)} of {formatMoney(total, currency)}
            </p>
          </div>
          <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${total ? Math.round((approved / total) * 100) : 0}%` }}
            />
          </div>
        </div>
      </div>

      {milestones.length === 0 ? (
        <div className="card">
          <EmptyState
            title="No milestones yet"
            description={
              isClient
                ? "Break the work into stages so both sides know what is due when."
                : "The client has not added milestones yet."
            }
          />
        </div>
      ) : (
        <ul className="space-y-3">
          {milestones.map((milestone) => {
            const status = MILESTONE_STATUS[milestone.status];
            return (
              <li key={milestone.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900">{milestone.title}</p>
                      <Badge className={status.className}>{status.label}</Badge>
                    </div>
                    {milestone.description ? (
                      <p className="mt-1.5 text-sm text-slate-600">{milestone.description}</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="size-3.5" />
                        Due {formatDate(milestone.due_date)}
                      </span>
                    </div>
                  </div>
                  <p className="text-lg font-bold text-slate-900">
                    {formatMoney(milestone.amount, currency)}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {isDeveloper && milestone.status === "pending" ? (
                    <form action={setMilestoneStatusAction}>
                      <input type="hidden" name="milestoneId" value={milestone.id} />
                      <input type="hidden" name="workspaceId" value={workspaceId} />
                      <input type="hidden" name="status" value="in_progress" />
                      <Button type="submit" size="sm" variant="outline">
                        Start this milestone
                      </Button>
                    </form>
                  ) : null}

                  {isDeveloper && ["pending", "in_progress"].includes(milestone.status) ? (
                    <form action={setMilestoneStatusAction}>
                      <input type="hidden" name="milestoneId" value={milestone.id} />
                      <input type="hidden" name="workspaceId" value={workspaceId} />
                      <input type="hidden" name="status" value="submitted" />
                      <Button type="submit" size="sm">
                        Submit for review
                      </Button>
                    </form>
                  ) : null}

                  {isClient && milestone.status === "submitted" ? (
                    <form action={setMilestoneStatusAction}>
                      <input type="hidden" name="milestoneId" value={milestone.id} />
                      <input type="hidden" name="workspaceId" value={workspaceId} />
                      <input type="hidden" name="status" value="approved" />
                      <Button type="submit" size="sm">
                        Approve milestone
                      </Button>
                    </form>
                  ) : null}

                  {isClient && milestone.status !== "approved" ? (
                    <form action={deleteMilestoneAction} className="ml-auto">
                      <input type="hidden" name="milestoneId" value={milestone.id} />
                      <input type="hidden" name="workspaceId" value={workspaceId} />
                      <Button type="submit" size="sm" variant="ghost" aria-label="Delete milestone">
                        <Trash2 className="size-3.5" />
                      </Button>
                    </form>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {isClient ? (
        <form action={formAction} className="card space-y-4 p-5">
          <p className="text-sm font-semibold text-slate-900">Add a milestone</p>
          {state.message ? (
            <Alert tone={state.ok ? "success" : "danger"}>{state.message}</Alert>
          ) : null}
          <input type="hidden" name="workspaceId" value={workspaceId} />

          <Field label="Title" htmlFor="ms-title" required error={state.fieldErrors?.title}>
            <Input id="ms-title" name="title" placeholder="Beta release" required minLength={3} />
          </Field>

          <Field label="Description" htmlFor="ms-description">
            <Textarea id="ms-description" name="description" rows={2} placeholder="What has to be delivered for this stage." />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Amount (${currency})`} htmlFor="ms-amount">
              <Input id="ms-amount" name="amount" type="number" min={0} step="1" defaultValue={0} />
            </Field>
            <Field label="Due date" htmlFor="ms-due">
              <Input id="ms-due" name="dueDate" type="date" />
            </Field>
          </div>

          <SubmitButton size="sm">
            <Plus className="size-4" />
            Add milestone
          </SubmitButton>
        </form>
      ) : null}
    </div>
  );
}
