import { z } from "zod";

/**
 * Server-side validation schemas.  Every server action parses its input with
 * these before touching the database — the client-side form is a convenience,
 * never the source of truth.
 */

const trimmed = (min: number, max: number, field: string) =>
  z
    .string()
    .trim()
    .min(min, `${field} must be at least ${min} characters`)
    .max(max, `${field} must be at most ${max} characters`);

export const skillsSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(15, "Pick at most 15 skills")
  .default([]);

export const projectSchema = z
  .object({
    title: trimmed(8, 140, "Title"),
    description: trimmed(30, 8000, "Description"),
    categoryId: z.string().uuid("Choose a category").nullable().optional(),
    skills: skillsSchema,
    budgetMin: z.coerce.number().min(0, "Budget cannot be negative").max(10_000_000),
    budgetMax: z.coerce.number().min(0, "Budget cannot be negative").max(10_000_000),
    currency: z.enum(["USD", "EUR", "KZT", "RUB"]).default("USD"),
    projectType: z.enum(["fixed", "hourly"]).default("fixed"),
    experienceLevel: z.enum(["junior", "middle", "senior"]).nullable().optional(),
    deadline: z.string().trim().min(1).nullable().optional(),
    durationDays: z.coerce.number().int().min(1).max(3650).nullable().optional(),
    status: z.enum(["draft", "open"]).default("open"),
  })
  .refine((data) => data.budgetMax >= data.budgetMin, {
    message: "The maximum budget must be greater than or equal to the minimum",
    path: ["budgetMax"],
  });

export type ProjectInput = z.infer<typeof projectSchema>;

export const proposalSchema = z.object({
  projectId: z.string().uuid(),
  coverLetter: trimmed(20, 4000, "Cover letter"),
  bidAmount: z.coerce.number().positive("Enter your price").max(10_000_000),
  deliveryDays: z.coerce.number().int().min(1, "Enter the delivery time").max(3650),
});

export const messageSchema = z.object({
  conversationId: z.string().uuid(),
  body: trimmed(1, 4000, "Message"),
});

export const profileSchema = z.object({
  fullName: trimmed(2, 80, "Name"),
  headline: z.string().trim().max(120).optional().or(z.literal("")),
  bio: z.string().trim().max(4000).optional().or(z.literal("")),
  country: z.string().trim().max(60).optional().or(z.literal("")),
  city: z.string().trim().max(60).optional().or(z.literal("")),
  skills: skillsSchema,
  hourlyRate: z.coerce.number().min(0).max(10_000).nullable().optional(),
  experienceLevel: z.enum(["junior", "middle", "senior"]).nullable().optional(),
  portfolioUrl: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  githubUrl: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  websiteUrl: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  available: z.coerce.boolean().default(true),
});

export const milestoneSchema = z.object({
  workspaceId: z.string().uuid(),
  title: trimmed(3, 140, "Title"),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  amount: z.coerce.number().min(0).max(10_000_000).default(0),
  dueDate: z.string().trim().min(1).nullable().optional(),
});

export const taskSchema = z.object({
  workspaceId: z.string().uuid(),
  title: trimmed(2, 200, "Title"),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  dueDate: z.string().trim().min(1).nullable().optional(),
  milestoneId: z.string().uuid().nullable().optional(),
});

export const reviewSchema = z.object({
  workspaceId: z.string().uuid(),
  rating: z.coerce.number().int().min(1, "Choose a rating").max(5),
  comment: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const reportSchema = z.object({
  reportedUserId: z.string().uuid(),
  projectId: z.string().uuid().nullable().optional(),
  reason: z.enum(["commission_bypass", "spam", "abuse", "fraud", "quality", "other"]),
  description: trimmed(10, 2000, "Description"),
});

export const registerSchema = z
  .object({
    fullName: trimmed(2, 80, "Name"),
    email: z.string().trim().email("Enter a valid e-mail"),
    password: z.string().min(8, "Use at least 8 characters").max(72),
    role: z.enum(["client", "developer"], { message: "Choose how you will use DevMarket" }),
  });

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid e-mail"),
  password: z.string().min(1, "Enter your password"),
});

/** Turns a ZodError into `{ field: "message" }` for the form components. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    result[key] ??= issue.message;
  }
  return result;
}
