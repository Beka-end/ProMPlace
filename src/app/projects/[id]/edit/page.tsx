import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProjectForm } from "@/components/forms/project-form";

export const metadata: Metadata = { title: "Edit project" };

export default async function EditProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireRole("client");
  const supabase = await createClient();

  const [{ data: project }, { data: categories }] = await Promise.all([
    supabase.from("projects").select("*").eq("id", id).single(),
    supabase.from("categories").select("id, name").order("sort_order"),
  ]);

  if (!project) notFound();
  if (project.client_id !== user.id) redirect(`/projects/${id}`);
  // Once a developer is selected the brief is part of the agreement.
  if (!["draft", "open"].includes(project.status)) redirect(`/projects/${id}`);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Edit project</h1>
      <p className="mt-1.5 mb-8 text-sm text-slate-500">
        Changes are visible to developers immediately.
      </p>
      <ProjectForm categories={categories ?? []} project={project} />
    </div>
  );
}
