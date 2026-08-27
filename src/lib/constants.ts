import type { Enums } from "@/lib/database.types";

export type ProjectStatus = Enums<"project_status">;
export type ProposalStatus = Enums<"proposal_status">;
export type MilestoneStatus = Enums<"milestone_status">;
export type TaskStatus = Enums<"task_status">;
export type PaymentStatus = Enums<"payment_status">;
export type ReportStatus = Enums<"report_status">;
export type UserRole = Enums<"user_role">;

interface StatusMeta {
  label: string;
  className: string;
  description?: string;
}

export const PROJECT_STATUS: Record<ProjectStatus, StatusMeta> = {
  draft: { label: "Draft", className: "bg-slate-100 text-slate-700 ring-slate-200" },
  open: {
    label: "Open",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    description: "Collecting proposals from developers.",
  },
  pending: {
    label: "Pending",
    className: "bg-amber-50 text-amber-700 ring-amber-200",
    description: "Developer selected, work has not started yet.",
  },
  in_progress: {
    label: "In Progress",
    className: "bg-blue-50 text-blue-700 ring-blue-200",
    description: "The developer is working on the project.",
  },
  submitted: {
    label: "Submitted",
    className: "bg-violet-50 text-violet-700 ring-violet-200",
    description: "Waiting for the client to review the delivery.",
  },
  revision: {
    label: "Revision",
    className: "bg-orange-50 text-orange-700 ring-orange-200",
    description: "The client asked for changes.",
  },
  completed: {
    label: "Completed",
    className: "bg-teal-50 text-teal-700 ring-teal-200",
    description: "Delivered and accepted.",
  },
  cancelled: { label: "Cancelled", className: "bg-rose-50 text-rose-700 ring-rose-200" },
};

/** The workspace lifecycle, in order, as shown in the status stepper. */
export const WORKSPACE_FLOW: ProjectStatus[] = [
  "pending",
  "in_progress",
  "submitted",
  "revision",
  "completed",
];

export const PROPOSAL_STATUS: Record<ProposalStatus, StatusMeta> = {
  pending: { label: "Pending", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  accepted: { label: "Accepted", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  rejected: { label: "Not selected", className: "bg-slate-100 text-slate-600 ring-slate-200" },
  withdrawn: { label: "Withdrawn", className: "bg-slate-100 text-slate-600 ring-slate-200" },
};

export const MILESTONE_STATUS: Record<MilestoneStatus, StatusMeta> = {
  pending: { label: "Pending", className: "bg-slate-100 text-slate-700 ring-slate-200" },
  in_progress: { label: "In progress", className: "bg-blue-50 text-blue-700 ring-blue-200" },
  submitted: { label: "Submitted", className: "bg-violet-50 text-violet-700 ring-violet-200" },
  approved: { label: "Approved", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};

export const TASK_STATUS: Record<TaskStatus, StatusMeta> = {
  todo: { label: "To do", className: "bg-slate-100 text-slate-700 ring-slate-200" },
  in_progress: { label: "In progress", className: "bg-blue-50 text-blue-700 ring-blue-200" },
  done: { label: "Done", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};

export const PAYMENT_STATUS: Record<PaymentStatus, StatusMeta> = {
  unpaid: { label: "Not funded", className: "bg-slate-100 text-slate-700 ring-slate-200" },
  pending: { label: "Payment due", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  escrow: { label: "In escrow", className: "bg-blue-50 text-blue-700 ring-blue-200" },
  released: { label: "Released", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  refunded: { label: "Refunded", className: "bg-rose-50 text-rose-700 ring-rose-200" },
};

export const REPORT_STATUS: Record<ReportStatus, StatusMeta> = {
  open: { label: "Open", className: "bg-rose-50 text-rose-700 ring-rose-200" },
  reviewing: { label: "Reviewing", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  resolved: { label: "Resolved", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  dismissed: { label: "Dismissed", className: "bg-slate-100 text-slate-600 ring-slate-200" },
};

export const EXPERIENCE_LEVELS = [
  { value: "junior", label: "Junior" },
  { value: "middle", label: "Middle" },
  { value: "senior", label: "Senior" },
] as const;

export const REPORT_REASONS = [
  { value: "commission_bypass", label: "Trying to work around the platform" },
  { value: "spam", label: "Spam or irrelevant messages" },
  { value: "abuse", label: "Abusive behaviour" },
  { value: "fraud", label: "Suspected fraud" },
  { value: "quality", label: "Quality of work" },
  { value: "other", label: "Something else" },
] as const;

/** Suggested skills, used by the project and profile forms. */
export const SKILL_SUGGESTIONS = [
  "TypeScript", "JavaScript", "React", "Next.js", "Vue.js", "Angular", "Node.js",
  "Python", "Django", "FastAPI", "Go", "Rust", "Java", "Kotlin", "Swift", "PHP", "Laravel",
  "PostgreSQL", "MySQL", "MongoDB", "Redis", "Supabase", "Firebase",
  "React Native", "Flutter", "iOS", "Android",
  "AWS", "Kubernetes", "Docker", "Terraform", "CI/CD",
  "LLM", "RAG", "Machine Learning", "Computer Vision", "pgvector",
  "Figma", "UI/UX", "Design Systems", "Tailwind CSS",
  "Telegram Bot API", "Playwright", "GraphQL", "REST API",
];

export const CURRENCIES = ["USD", "EUR", "KZT", "RUB"] as const;

/** Kept in sync with app_settings.platform_fee_percentage in the database. */
export const DEFAULT_PLATFORM_FEE_PERCENTAGE = 10;
