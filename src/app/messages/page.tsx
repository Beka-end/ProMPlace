import type { Metadata } from "next";
import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { timeAgo, truncate } from "@/lib/utils";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage() {
  const user = await requireUser("/messages");
  const supabase = await createClient();

  const { data: conversations } = await supabase
    .from("conversations")
    .select(
      "id, project_id, client_id, developer_id, last_message_at, created_at, projects(title, status)",
    )
    .or(`client_id.eq.${user.id},developer_id.eq.${user.id}`)
    .order("last_message_at", { ascending: false, nullsFirst: false });

  const otherIds = (conversations ?? []).map((conversation) =>
    conversation.client_id === user.id ? conversation.developer_id : conversation.client_id,
  );

  const { data: people } = otherIds.length
    ? await supabase.from("profiles").select("id, full_name, avatar_url, role").in("id", otherIds)
    : { data: [] };

  const { data: lastMessages } = conversations?.length
    ? await supabase
        .from("messages")
        .select("conversation_id, body, created_at, sender_id, read_at")
        .in(
          "conversation_id",
          conversations.map((conversation) => conversation.id),
        )
        .order("created_at", { ascending: false })
    : { data: [] };

  const latestByConversation = new Map<string, { body: string; created_at: string; sender_id: string; read_at: string | null }>();
  const unreadByConversation = new Map<string, number>();
  for (const message of lastMessages ?? []) {
    if (!latestByConversation.has(message.conversation_id)) {
      latestByConversation.set(message.conversation_id, message);
    }
    if (message.sender_id !== user.id && !message.read_at) {
      unreadByConversation.set(
        message.conversation_id,
        (unreadByConversation.get(message.conversation_id) ?? 0) + 1,
      );
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Messages</h1>
      <p className="mt-1.5 mb-6 text-sm text-slate-500">
        One thread per project and developer. Contact details and payment links are blocked here.
      </p>

      {conversations && conversations.length > 0 ? (
        <ul className="card divide-y divide-slate-100 overflow-hidden">
          {conversations.map((conversation) => {
            const otherId =
              conversation.client_id === user.id ? conversation.developer_id : conversation.client_id;
            const person = people?.find((candidate) => candidate.id === otherId);
            const latest = latestByConversation.get(conversation.id);
            const unread = unreadByConversation.get(conversation.id) ?? 0;

            return (
              <li key={conversation.id}>
                <Link
                  href={`/messages/${conversation.id}`}
                  className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-slate-50"
                >
                  <Avatar name={person?.full_name} url={person?.avatar_url} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {person?.full_name ?? "User"}
                      </p>
                      {unread > 0 ? (
                        <span className="grid min-w-5 place-items-center rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">
                          {unread}
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {conversation.projects?.title ?? "Project"}
                    </p>
                    <p className="mt-1 truncate text-sm text-slate-600">
                      {latest ? truncate(latest.body, 90) : "No messages yet"}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {timeAgo(latest?.created_at ?? conversation.created_at)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="card">
          <EmptyState
            icon={<MessagesSquare className="size-10" />}
            title="No conversations yet"
            description={
              user.profile.role === "developer"
                ? "A chat opens automatically when you send a proposal."
                : "A chat opens when a developer sends you a proposal."
            }
            action={
              <ButtonLink href={user.profile.role === "developer" ? "/projects" : "/projects/new"}>
                {user.profile.role === "developer" ? "Find projects" : "Post a project"}
              </ButtonLink>
            }
          />
        </div>
      )}
    </div>
  );
}
