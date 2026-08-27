"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Send, ShieldAlert, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { sendMessageAction, markConversationReadAction } from "@/lib/actions/messages";
import { IDLE } from "@/lib/actions/types";
import { inspectMessage, REASON_LABELS } from "@/lib/guard/contact-filter";
import { Avatar } from "@/components/ui/avatar";
import { Alert } from "@/components/ui/alert";
import { cn, formatDateTime } from "@/lib/utils";
import type { Tables } from "@/lib/database.types";

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

type Participant = Pick<Tables<"profiles">, "id" | "full_name" | "avatar_url">;

export function ChatPanel({
  conversationId,
  currentUserId,
  initialMessages,
  participants,
  disabled,
  disabledReason,
}: {
  conversationId: string;
  currentUserId: string;
  initialMessages: ChatMessage[];
  participants: Participant[];
  disabled?: boolean;
  disabledReason?: string;
}) {
  // Messages that arrived over the realtime channel since this render.  The
  // server-rendered list stays the source of truth; anything it already
  // contains is filtered out, so no state has to be synced in an effect.
  const listRef = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState<ChatMessage[]>([]);
  const [state, formAction, pending] = useActionState(sendMessageAction, IDLE);
  const [draft, setDraft] = useState("");
  const [handledState, setHandledState] = useState(state);

  const messages = useMemo(() => {
    const known = new Set(initialMessages.map((message) => message.id));
    return [...initialMessages, ...live.filter((message) => !known.has(message.id))];
  }, [initialMessages, live]);

  // A successful send clears the composer; a blocked one keeps the text so the
  // sender can edit it.  Adjusting state during render is the supported way to
  // react to a changed prop without an effect.
  if (state !== handledState) {
    setHandledState(state);
    if (state.ok) {
      // The textarea is controlled, so clearing the draft clears the composer.
      setDraft("");
      const sent = state.data?.message as ChatMessage | null | undefined;
      if (sent?.id) {
        setLive((current) =>
          current.some((message) => message.id === sent.id) ? current : [...current, sent],
        );
      }
    }
  }

  const byId = useCallback(
    (id: string) => participants.find((person) => person.id === id),
    [participants],
  );

  // Live updates for messages sent by the other side.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`conversation:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as ChatMessage;
          setLive((current) =>
            current.some((message) => message.id === incoming.id) ? current : [...current, incoming],
          );
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  useEffect(() => {
    void markConversationReadAction(conversationId);
  }, [conversationId]);

  // Instant, local warning while typing — the authoritative check runs on the
  // server and in the database.
  const preview = draft.trim().length > 3 ? inspectMessage(draft) : null;
  const blockedNow = Boolean(preview?.blocked);
  const blocked = state.data?.blocked === true;
  const violationCount = state.data?.violationCount as number | null | undefined;
  const userBlocked = state.data?.userBlocked === true;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={listRef} className="chat-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            No messages yet. Say hello and ask what you need to know about the project.
          </p>
        ) : null}

        {messages.map((message, index) => {
          const mine = message.sender_id === currentUserId;
          const author = byId(message.sender_id);
          const previous = messages[index - 1];
          const showAvatar = !previous || previous.sender_id !== message.sender_id;

          return (
            <div key={message.id} className={cn("flex gap-2.5", mine && "flex-row-reverse")}>
              <div className="w-8 shrink-0">
                {showAvatar ? (
                  <Avatar name={author?.full_name} url={author?.avatar_url} size="sm" />
                ) : null}
              </div>
              <div className={cn("max-w-[min(32rem,80%)]", mine && "text-right")}>
                {showAvatar ? (
                  <p className="mb-1 text-xs font-medium text-slate-500">
                    {mine ? "You" : (author?.full_name ?? "User")}
                  </p>
                ) : null}
                <div
                  className={cn(
                    "inline-block rounded-2xl px-3.5 py-2.5 text-left text-sm whitespace-pre-wrap",
                    mine
                      ? "rounded-br-md bg-brand-600 text-white"
                      : "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200",
                  )}
                >
                  {message.body}
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(message.created_at)}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-slate-200 bg-white p-4">
        {blocked ? (
          <Alert tone="danger" title="Message not sent" className="mb-3">
            <p>{state.message}</p>
            {typeof violationCount === "number" ? (
              <p className="mt-1.5 text-xs">
                Recorded violations: <strong>{violationCount}</strong>.
                {userBlocked
                  ? " Your account has been blocked."
                  : " Repeated attempts lead to a block."}
              </p>
            ) : null}
          </Alert>
        ) : null}

        {!blocked && state.message && !state.ok ? (
          <Alert tone="danger" className="mb-3">
            {state.message}
          </Alert>
        ) : null}

        {blockedNow && !blocked ? (
          <Alert tone="warning" className="mb-3">
            This message looks like it contains{" "}
            {preview!.reasons.map((reason) => REASON_LABELS[reason]).join(", ")}. It will not be
            delivered — keep the conversation on DevMarket.
          </Alert>
        ) : null}

        {disabled ? (
          <p className="rounded-lg bg-slate-100 px-3 py-2.5 text-sm text-slate-500">
            {disabledReason ?? "You cannot send messages in this conversation."}
          </p>
        ) : (
          <form action={formAction} className="flex items-end gap-2">
            <input type="hidden" name="conversationId" value={conversationId} />
            <textarea
              name="body"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              rows={2}
              maxLength={4000}
              placeholder="Write a message…  (Ctrl+Enter to send)"
              className={cn(
                "block max-h-40 min-h-11 w-full resize-y rounded-lg border px-3 py-2.5 text-sm shadow-sm",
                "focus:ring-2 focus:outline-none",
                blockedNow
                  ? "border-amber-400 focus:border-amber-500 focus:ring-amber-100"
                  : "border-slate-300 focus:border-brand-500 focus:ring-brand-100",
              )}
              required
            />
            <button
              type="submit"
              disabled={pending || !draft.trim()}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 disabled:bg-brand-300"
            >
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        )}

        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-400">
          {blockedNow ? (
            <ShieldAlert className="size-3.5 text-amber-500" />
          ) : (
            <ShieldCheck className="size-3.5 text-emerald-500" />
          )}
          Contact details and payment links are blocked automatically. Everything stays on DevMarket.
        </p>
      </div>
    </div>
  );
}
