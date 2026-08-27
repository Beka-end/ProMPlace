import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProjectForm } from "@/components/forms/project-form";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Post a project" };

export default async function NewProjectPage() {
  const user = await requireRole("client", "/projects/new");
  const supabase = await createClient();
  const { data: categories } = await supabase
    .from("categories")
    .select("id, name")
    .order("sort_order");

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Post a project</h1>
      <p className="mt-1.5 mb-8 text-sm text-slate-500">
        A clear brief gets better proposals. Describe the outcome you need, not only the stack.
      </p>

      {user.profile.is_blocked ? (
        <Alert tone="danger" title="Your account is blocked" className="mb-6">
          {user.profile.blocked_reason ?? "Contact support for details."}
        </Alert>
      ) : (
        <ProjectForm categories={categories ?? []} />
      )}
    </div>
  );
}
