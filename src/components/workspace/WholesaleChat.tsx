import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Reply, Send, X } from "lucide-react";
import { WholesaleService, type WholesaleMessage } from "@/lib/pharmacy-service";
import { useAuth } from "@/hooks/useAuth";
import { errorText, inputCls, primaryBtn } from "./ws-ui";

export function usePartnerOnline(
  buyerId: string,
  supplierId: string,
  side: "buyer" | "supplier",
  enabled = true,
): boolean | null {
  const { user } = useAuth();
  const presence = useQuery({
    queryKey: ["business-chat-online", user?.id, buyerId, supplierId, side],
    queryFn: () => WholesaleService.partnerOnline(buyerId, supplierId, side),
    enabled: enabled && !!user && !!buyerId && !!supplierId,
    refetchInterval: 5000,
    retry: 1,
    refetchOnWindowFocus: "always",
  });
  return !enabled || presence.isError ? null : (presence.data ?? null);
}
export function OnlineBadge({
  online,
  reconnecting = false,
}: {
  online: boolean | null;
  reconnecting?: boolean;
}) {
  const label = reconnecting
    ? "Reconnecting…"
    : online === null
      ? "Checking status…"
      : online
        ? "Online"
        : "Offline";
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${online && !reconnecting ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${online && !reconnecting ? "bg-emerald-500" : "bg-slate-400"}`}
      />
      {label}
    </span>
  );
}
type ChatProps = {
  buyerId: string;
  supplierId: string;
  side: "buyer" | "supplier";
  myName: string;
  partnerName: string;
  onClose: () => void;
  orderRef?: string;
};
type Outgoing = WholesaleMessage & { delivery: "sending" | "sent" | "failed" };
export function WholesaleChat(props: ChatProps) {
  const { user } = useAuth();
  return (
    <ChatThread key={`${user?.id}:${props.buyerId}:${props.supplierId}:${props.side}`} {...props} />
  );
}
function ChatThread({
  buyerId,
  supplierId,
  side,
  myName,
  partnerName,
  onClose,
  orderRef,
}: ChatProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [client] = useState(() => crypto.randomUUID());
  const [text, setText] = useState(orderRef ? `Re order ${orderRef}: ` : "");
  const [reply, setReply] = useState<WholesaleMessage | null>(null);
  const [outbox, setOutbox] = useState<Outgoing[]>([]);
  const [busy, setBusy] = useState(false),
    [sendError, setSendError] = useState(""),
    [activityError, setActivityError] = useState(false),
    [atBottom, setAtBottom] = useState(true);
  const sending = useRef(false),
    activityRunning = useRef(false),
    typingUntil = useRef(0),
    lastTyping = useRef(false),
    readIds = useRef(new Set<string>()),
    messages = useRef<WholesaleMessage[]>([]),
    end = useRef<HTMLDivElement>(null),
    composer = useRef<HTMLTextAreaElement>(null),
    stick = useRef(true);
  const chat = useQuery({
    queryKey: ["business-chat", user?.id, buyerId, supplierId, side],
    queryFn: () => WholesaleService.chatSnapshot(buyerId, supplierId, side),
    enabled: !!user,
    refetchInterval: 2000,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    retry: 1,
  });
  messages.current = chat.data?.messages ?? [];
  const confirmed = messages.current;
  useEffect(() => {
    if (!confirmed.length) return;
    const requests = new Set(confirmed.map((message) => message.client_request));
    setOutbox((items) => {
      const remaining = items.filter((message) => !requests.has(message.client_request));
      return remaining.length === items.length ? items : remaining;
    });
  }, [confirmed]);
  const pending = outbox.filter(
    (message) => !confirmed.some((m) => m.client_request === message.client_request),
  );
  const visible = [...confirmed, ...pending];
  const activity = useCallback(async () => {
    if (activityRunning.current || document.hidden || !navigator.onLine) return;
    const seen = stick.current
      ? messages.current
          .filter((m) => m.sender_side !== side && !readIds.current.has(m.id))
          .map((m) => m.id)
      : [];
    const typing = typingUntil.current > Date.now();
    if (!seen.length && !typing && !lastTyping.current) return;
    activityRunning.current = true;
    try {
      await WholesaleService.chatActivity(buyerId, supplierId, side, client, typing, seen);
      seen.forEach((id) => readIds.current.add(id));
      if (seen.length) void qc.invalidateQueries({ queryKey: ["business-chat-unread"] });
      lastTyping.current = typing;
      setActivityError(false);
    } catch {
      setActivityError(true);
    } finally {
      activityRunning.current = false;
    }
  }, [buyerId, supplierId, side, client, qc]);
  const lastMessage = confirmed.at(-1)?.id;
  useEffect(() => {
    void activity();
  }, [lastMessage, activity]);
  useEffect(() => {
    const resume = () => {
      if (!document.hidden) {
        void chat.refetch();
        void activity();
      }
    };
    const timer = window.setInterval(() => void activity(), 3000);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
      void WholesaleService.chatActivity(buyerId, supplierId, side, client, false).catch(() => {});
    };
  }, [activity, buyerId, supplierId, side, client, chat.refetch]);
  useEffect(() => {
    if (stick.current) end.current?.scrollIntoView?.({ block: "end" });
  }, [lastMessage, pending.length]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", close);
    composer.current?.focus();
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  const deliver = async (message: Outgoing) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setSendError("");
    setOutbox((items) =>
      items.map((m) => (m.id === message.id ? { ...m, delivery: "sending" } : m)),
    );
    try {
      await WholesaleService.sendChatMessage(
        buyerId,
        supplierId,
        side,
        message.body,
        message.client_request!,
        message.reply_to ?? null,
      );
      setOutbox((items) =>
        items.map((m) => (m.id === message.id ? { ...m, delivery: "sent" } : m)),
      );
      void chat.refetch();
      void qc.invalidateQueries({ queryKey: ["business-conversations"] });
      void qc.invalidateQueries({ queryKey: ["business-chat-unread"] });
    } catch (error) {
      setOutbox((items) =>
        items.map((m) => (m.id === message.id ? { ...m, delivery: "failed" } : m)),
      );
      setSendError(errorText(error));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const body = text.trim();
    if (!body || !user || sending.current) return;
    const request = crypto.randomUUID();
    const message: Outgoing = {
      id: request,
      client_request: request,
      buyer_pharmacy_id: buyerId,
      supplier_id: supplierId,
      sender_id: user.id,
      sender_side: side,
      sender_name: myName,
      body,
      created_at: new Date().toISOString(),
      reply_to: reply?.id ?? null,
      reply: reply ? { id: reply.id, body: reply.body, sender_name: reply.sender_name } : null,
      delivery: "sending",
    };
    setOutbox((items) => [...items, message]);
    setText("");
    setReply(null);
    typingUntil.current = 0;
    void activity();
    stick.current = true;
    setAtBottom(true);
    void deliver(message);
  };
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`Conversation with ${partnerName}`}
        className="w-full sm:w-[480px] h-[100dvh] max-h-[100dvh] bg-white shadow-xl flex flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="p-4 border-b border-slate-200 flex items-center gap-3 shrink-0">
          <MessageCircle className="w-5 h-5 text-blue-600" />
          <div className="flex-1 min-w-0">
            <h2 className="font-black text-sm truncate">{partnerName}</h2>
            <OnlineBadge online={chat.data?.online ?? null} reconnecting={chat.isError} />
            {orderRef && <span className="ml-2 text-[10px] text-blue-700">Order {orderRef}</span>}
          </div>
          <button aria-label="Close chat" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </header>
        {chat.isError && (
          <p role="alert" className="p-3 text-xs bg-amber-50">
            Conversation could not refresh.{" "}
            <button className="font-bold underline" onClick={() => void chat.refetch()}>
              Retry connection
            </button>
          </p>
        )}
        <div
          role="log"
          aria-label="Conversation messages"
          aria-live="polite"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3 bg-slate-50"
          onScroll={(event) => {
            const node = event.currentTarget;
            stick.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
            setAtBottom(stick.current);
          }}
        >
          {chat.isPending && (
            <p className="text-center text-xs text-slate-500">Loading messages…</p>
          )}
          {chat.isSuccess && visible.length === 0 && (
            <p className="text-xs text-slate-400 text-center mt-8">No messages yet. Say hello.</p>
          )}
          {visible.map((message) => {
            const mine = message.sender_side === side;
            const delivery = "delivery" in message ? message.delivery : null;
            return (
              <article
                key={message.id}
                aria-label={`${mine ? "Sent" : "Received"} message`}
                className={`flex gap-1 items-end ${mine ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-blue-600 text-white" : "bg-white border border-slate-200 text-slate-800"}`}
                >
                  {message.sender_id !== user?.id && message.sender_name && (
                    <div
                      className={`text-[10px] font-bold ${mine ? "text-blue-100" : "text-slate-500"}`}
                    >
                      {message.sender_name}
                    </div>
                  )}
                  {message.reply && (
                    <blockquote
                      className={`border-l-2 pl-2 mb-2 text-xs ${mine ? "border-blue-200 text-blue-100" : "border-blue-400 text-slate-500"}`}
                      aria-label="Replying to message"
                    >
                      <b>{message.reply.sender_name || "Message"}</b>
                      <div className="line-clamp-2">{message.reply.body}</div>
                    </blockquote>
                  )}
                  <div className="whitespace-pre-wrap break-words">{message.body}</div>
                  <div className={`text-[10px] mt-1 ${mine ? "text-blue-100" : "text-slate-400"}`}>
                    <time
                      dateTime={message.created_at}
                      title={new Date(message.created_at).toLocaleString()}
                    >
                      {new Date(message.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                    {mine && (
                      <span className="ml-2">
                        {delivery === "failed"
                          ? "Not sent"
                          : delivery === "sending"
                            ? "Sending…"
                            : message.seen
                              ? "Seen"
                              : "Sent"}
                      </span>
                    )}
                  </div>
                  {delivery === "failed" && (
                    <button
                      className="mt-1 text-xs underline font-bold"
                      disabled={busy}
                      onClick={() => void deliver(message as Outgoing)}
                    >
                      Retry message
                    </button>
                  )}
                </div>
                {!delivery && (
                  <button
                    className="p-2 text-slate-500 hover:text-blue-600 shrink-0"
                    aria-label={`Reply to ${message.sender_name || "message"}: ${message.body.slice(0, 50)}`}
                    onClick={() => {
                      setReply(message);
                      composer.current?.focus();
                    }}
                  >
                    <Reply className="w-4 h-4" />
                  </button>
                )}
              </article>
            );
          })}
          <div ref={end} />
        </div>
        {!atBottom && (
          <button
            className="text-xs py-2 text-blue-700 font-bold"
            onClick={() => {
              stick.current = true;
              setAtBottom(true);
              end.current?.scrollIntoView?.({ block: "end" });
            }}
          >
            Latest messages ↓
          </button>
        )}
        {chat.data?.typing && (
          <p role="status" className="px-4 py-2 text-xs text-slate-500">
            {partnerName} is typing…
          </p>
        )}
        {activityError && (
          <p className="px-4 py-1 text-xs text-amber-700">Read status is reconnecting…</p>
        )}
        {sendError && (
          <p role="alert" className="px-4 py-2 text-xs text-red-700">
            {sendError}
          </p>
        )}
        <form
          onSubmit={submit}
          className="p-3 border-t border-slate-200 space-y-2 shrink-0 bg-white"
        >
          {reply && (
            <div className="flex gap-2 items-center bg-slate-50 border-l-2 border-blue-500 p-2 rounded text-xs">
              <div className="flex-1 min-w-0">
                <b>Replying to {reply.sender_name || "message"}</b>
                <p className="truncate">{reply.body}</p>
              </div>
              <button type="button" aria-label="Cancel reply" onClick={() => setReply(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              ref={composer}
              aria-label="Message"
              className={`${inputCls} min-h-12 max-h-32 resize-y`}
              rows={2}
              maxLength={2000}
              placeholder="Type a message…"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                typingUntil.current = event.target.value.trim() ? Date.now() + 5000 : 0;
                void activity();
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  submit();
                }
              }}
            />
            <button aria-label="Send" className={primaryBtn} disabled={busy || !text.trim()}>
              <Send className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[10px] text-slate-400">Enter to send · Shift + Enter for a new line</p>
        </form>
      </section>
    </div>
  );
}
