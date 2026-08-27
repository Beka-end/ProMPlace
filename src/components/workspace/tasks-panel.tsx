"use client";

import { useActionState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createTaskAction, deleteTaskAction, setTaskStatusAction } from "@/lib/actions/workspace";
import { IDLE } from "@/lib/actions/types";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { TASK_STATUS, type TaskStatus } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import type { Tables } from "@/lib/database.types";

const COLUMNS: TaskStatus[] = ["todo", "in_progress", "done"];

export function TasksPanel({
  workspaceId,
  tasks,
  milestones,
}: {
  workspaceId: string;
  tasks: Tables<"tasks">[];
  milestones: Pick<Tables<"milestones">, "id" | "title">[];
}) {
  const [state, formAction] = useActionState(createTaskAction, IDLE);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        {COLUMNS.map((column) => {
          const columnTasks = tasks.filter((task) => task.status === column);
          const meta = TASK_STATUS[column];

          return (
            <section key={column} className="rounded-2xl bg-slate-100/70 p-3">
              <div className="flex items-center justify-between px-1 pb-3">
                <p className="text-sm font-semibold text-slate-700">{meta.label}</p>
                <span className="text-xs text-slate-500">{columnTasks.length}</span>
              </div>

              <ul className="space-y-2">
                {columnTasks.map((task) => (
                  <li key={task.id} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                    <p className="text-sm font-medium text-slate-900">{task.title}</p>
                    {task.description ? (
                      <p className="mt-1 text-xs text-slate-500">{task.description}</p>
                    ) : null}
                    {task.due_date ? (
                      <Badge className="mt-2 bg-slate-100 text-slate-600 ring-slate-200">
                        Due {formatDate(task.due_date)}
                      </Badge>
                    ) : null}

                    <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-2.5">
                      {COLUMNS.filter((target) => target !== column).map((target) => (
                        <form key={target} action={setTaskStatusAction}>
                          <input type="hidden" name="taskId" value={task.id} />
                          <input type="hidden" name="workspaceId" value={workspaceId} />
                          <input type="hidden" name="status" value={target} />
                          <button
                            type="submit"
                            className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            → {TASK_STATUS[target].label}
                          </button>
                        </form>
                      ))}
                      <form action={deleteTaskAction} className="ml-auto">
                        <input type="hidden" name="taskId" value={task.id} />
                        <input type="hidden" name="workspaceId" value={workspaceId} />
                        <button
                          type="submit"
                          aria-label="Delete task"
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </form>
                    </div>
                  </li>
                ))}

                {columnTasks.length === 0 ? (
                  <li className="rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-400">
                    Nothing here
                  </li>
                ) : null}
              </ul>
            </section>
          );
        })}
      </div>

      <form action={formAction} className="card space-y-4 p-5">
        <p className="text-sm font-semibold text-slate-900">Add a task</p>
        {state.message ? <Alert tone={state.ok ? "success" : "danger"}>{state.message}</Alert> : null}
        <input type="hidden" name="workspaceId" value={workspaceId} />

        <Field label="Title" htmlFor="task-title" required error={state.fieldErrors?.title}>
          <Input id="task-title" name="title" placeholder="Set up the staging environment" required minLength={2} />
        </Field>

        <Field label="Details" htmlFor="task-description">
          <Textarea id="task-description" name="description" rows={2} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Milestone" htmlFor="task-milestone">
            <Select id="task-milestone" name="milestoneId" defaultValue="">
              <option value="">No milestone</option>
              {milestones.map((milestone) => (
                <option key={milestone.id} value={milestone.id}>
                  {milestone.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Due date" htmlFor="task-due">
            <Input id="task-due" name="dueDate" type="date" />
          </Field>
        </div>

        <SubmitButton size="sm">
          <Plus className="size-4" />
          Add task
        </SubmitButton>
      </form>
    </div>
  );
}
