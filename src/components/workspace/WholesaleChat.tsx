import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Send, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { WholesaleService } from "@/lib/pharmacy-service";
import { localStockEnabled } from "@/lib/local-stock-client";
import { useAuth } from "@/hooks/useAuth";
import { errorText, inputCls, primaryBtn } from "./ws-ui";
export function usePartnerOnline(
  buyerId: string,
  supplierId: string,
  side: "buyer" | "supplier",
  enabled = true,
) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["business-online", user?.id, buyerId, supplierId, side],
    queryFn: () => WholesaleService.partnerOnline(buyerId, supplierId, side),
    enabled: enabled && !!user && !!buyerId && !!supplierId,
    refetchInterval: 15000,
    retry: false,
  });
  return q.isSuccess ? q.data : null;
}
export function OnlineBadge({ online }: { online: boolean | null }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${online ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
    >
      <span className={`size-1.5 rounded-full ${online ? "bg-emerald-500" : "bg-slate-400"}`} />
      {online === null ? "Status unavailable" : online ? "Online" : "Offline"}
    </span>
  );
}
export function WholesaleChat({
  buyerId,
  supplierId,
  side,
  myName,
  partnerName,
  onClose,
  orderRef,
}: {
  buyerId: string;
  supplierId: string;
  side: "buyer" | "supplier";
  myName: string;
  partnerName: string;
  onClose: () => void;
  orderRef?: string;
}) {
  const { user } = useAuth(),
    qc = useQueryClient();
  const [text, setText] = useState(orderRef ? `Re order ${orderRef}: ` : ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef<{ body: string; id: string } | null>(null),
    sending = useRef(false),
    end = useRef<HTMLDivElement>(null);
  const online = usePartnerOnline(buyerId, supplierId, side);
  const key = ["business-messages", user?.id, buyerId, supplierId, side];
  const q = useQuery({
    queryKey: key,
    queryFn: () => WholesaleService.messages(buyerId, supplierId, side),
    enabled: !!user,
    refetchInterval: 5000,
    retry: false,
  });
  const msgs = q.data ?? [];
  useEffect(() => {
    if (localStockEnabled) return;
    const ch = supabase
      .channel(`order-messages:${buyerId}:${supplierId}:${side}:${user?.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "wholesale_messages",
          filter: `buyer_pharmacy_id=eq.${buyerId}`,
        },
        () => {
          void qc.invalidateQueries({
            queryKey: ["business-messages", user?.id, buyerId, supplierId, side],
          });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [buyerId, supplierId, side, user?.id, qc]);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [msgs.length]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || !user || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    if (pending.current?.body !== body) pending.current = { body, id: crypto.randomUUID() };
    try {
      await WholesaleService.sendMessage({
        buyerId,
        supplierId,
        side,
        senderId: user.id,
        senderName: myName,
        body,
        requestId: pending.current.id,
      });
      pending.current = null;
      setText("");
      await Promise.all([
        q.refetch(),
        qc.invalidateQueries({ queryKey: ["business-conversations"] }),
      ]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`Chat with ${partnerName}`}
        className="w-full sm:w-96 h-full bg-white shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="p-4 border-b flex items-center gap-3">
          <MessageCircle className="size-5 text-blue-600" />
          <div className="flex-1 min-w-0">
            <h2 className="font-bold truncate">{partnerName}</h2>
            <OnlineBadge online={online} />
            {orderRef && <p className="text-xs">Order {orderRef}</p>}
          </div>
          <button aria-label="Close chat" onClick={onClose}>
            <X className="size-4" />
          </button>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2 bg-slate-50">
          {q.error && (
            <p role="alert" className="text-sm text-rose-700">
              {errorText(q.error)}{" "}
              <button className="underline" onClick={() => void q.refetch()}>
                Retry loading messages
              </button>
            </p>
          )}
          {q.isPending && <p>Loading messages...</p>}
          {q.isSuccess && !msgs.length && (
            <p className="text-sm text-slate-500">
              No messages yet. Send a message to start this conversation.
            </p>
          )}
          {msgs.map((m) => (
            <article
              key={m.id}
              className={`flex ${m.sender_side === side ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.sender_side === side ? "bg-blue-600 text-white" : "bg-white border"}`}
              >
                <p className="text-xs font-bold">{m.sender_name}</p>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <time className="text-[10px]">
                  {new Date(m.created_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </div>
            </article>
          ))}
          <div ref={end} />
        </div>
        {error && (
          <p role="alert" className="px-3 text-sm text-rose-700">
            {error}
          </p>
        )}
        <form onSubmit={send} className="p-3 border-t flex gap-2">
          <input
            aria-label="Message"
            className={inputCls}
            maxLength={2000}
            placeholder="Type a message..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={busy}
          />
          <button aria-label="Send" className={primaryBtn} disabled={busy || !text.trim()}>
            <Send className="size-4" />
          </button>
        </form>
        <p className="px-3 pb-2 text-xs text-slate-500">
          Messages can be sent while the other business is offline.
        </p>
      </section>
    </div>
  );
}
