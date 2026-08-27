import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Briefcase, Flag } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ChatPanel } from "@/components/chat/chat-panel";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { PROJECT_STATUS } from "@/lib/constants";

export const metadata: Metadata = { title: "Conversation" };

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser(`/messages/${id}`);
  const supabase = await createClient();

  const { data: conversation } = await supabase
    .from("conversations")
    .select("*, projects(id, title, status)")
    .eq("id", id)
    .single();

  if (!conversation) notFound();

  const otherId =
    conversation.client_id === user.id ? conversation.developer_id : conversation.client_id;

  const [{ data: people }, { data: messages }, { data: workspace }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, avatar_url, headline, role").in("id", [conversation.client_id, conversation.developer_id]),
    supabase
      .from("messages")
      .select("id, conversation_id, sender_id, body, created_at")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true })
      .limit(200),
    supabase.from("workspaces").select("id").eq("project_id", conversation.project_id).maybeSingle(),
  ]);

  const other = people?.find((person) => person.id === otherId);
  const project = conversation.projects;
  const status = project ? PROJECT_STATUS[project.status] : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <Link
        href="/messages"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="size-4" />
        All conversations
      </Link>

      <div className="card mt-4 flex h-[calc(100dvh-13rem)] min-h-[32rem] flex-col overflow-hidden">
        <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-3.5">
          <Avatar name={other?.full_name} url={other?.avatar_url} />
          <div className="min-w-0 flex-1">
            <Link
              href={`/profile/${other?.id}`}
              className="block truncate text-sm font-semibold text-slate-900 hover:text-brand-700"
            >
              {other?.full_name ?? "User"}
            </Link>
            <p className="truncate text-xs text-slate-500">{other?.headline ?? other?.role}</p>
          </div>

          <div className="flex items-center gap-2">
            {status ? <Badge className={status.className}>{status.label}</Badge> : null}
            {workspace ? (
              <Link
                href={`/workspace/${workspace.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Briefcase className="size-3.5" />
                Workspace
              </Link>
            ) : project ? (
              <Link
                href={`/projects/${project.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Briefcase className="size-3.5" />
                Project
              </Link>
            ) : null}
          </div>
        </header>

        <div className="min-h-0 flex-1 bg-slate-50">
          <ChatPanel
            conversationId={conversation.id}
            currentUserId={user.id}
            initialMessages={messages ?? []}
            participants={people ?? []}
            disabled={user.profile.is_blocked}
            disabledReason={
              user.profile.is_blocked
                ? user.profile.blocked_reason ?? "Your account is blocked."
                : undefined
            }
          />
        </div>
      </div>

      <div className="mt-3 text-center">
        <Link
          href={`/report?user=${otherId}&project=${conversation.project_id}`}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-rose-600"
        >
          <Flag className="size-3.5" />
          Report this user
        </Link>
      </div>
    </div>
  );
}
