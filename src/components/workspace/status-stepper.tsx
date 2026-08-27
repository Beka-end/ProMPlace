import { Check } from "lucide-react";
import { PROJECT_STATUS, WORKSPACE_FLOW } from "@/lib/constants";
import type { Enums } from "@/lib/database.types";
import { cn } from "@/lib/utils";

/** Pending → In Progress → Submitted → Revision → Completed */
export function StatusStepper({ status }: { status: Enums<"project_status"> }) {
  // Revision is a loop back from Submitted; show it only when it is happening.
  const steps = WORKSPACE_FLOW.filter((step) => step !== "revision" || status === "revision");
  const currentIndex = steps.indexOf(status);

  return (
    <ol className="flex flex-wrap items-center gap-y-3">
      {steps.map((step, index) => {
        const meta = PROJECT_STATUS[step];
        const done = currentIndex > index;
        const active = currentIndex === index;

        return (
          <li key={step} className="flex items-center">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                  done && "bg-emerald-500 text-white",
                  active && "bg-brand-600 text-white ring-4 ring-brand-100",
                  !done && !active && "bg-slate-200 text-slate-500",
                )}
              >
                {done ? <Check className="size-3.5" /> : index + 1}
              </span>
              <span
                className={cn(
                  "text-xs font-medium whitespace-nowrap",
                  active ? "text-slate-900" : "text-slate-500",
                )}
              >
                {meta.label}
              </span>
            </div>
            {index < steps.length - 1 ? (
              <span
                className={cn("mx-2 h-px w-6 sm:w-10", done ? "bg-emerald-400" : "bg-slate-200")}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
