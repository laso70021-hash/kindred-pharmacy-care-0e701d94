import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useUnreadBusinessMessages } from "@/hooks/useUnreadBusinessMessages";
import { WholesaleService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { WholesaleChat } from "./WholesaleChat";
import { cardCls, Empty, errorText, ghostBtn, inputCls, SectionHeader } from "./ws-ui";

export function BusinessMessagesTab({ ws }: { ws: Workspace }) {
  const { user } = useAuth();
  const unread = useUnreadBusinessMessages(ws, user?.id ?? "", true);
  const conversations = useQuery({
    queryKey: ["business-conversations", ws.id, user?.id, ws.role, ws.access?.revision],
    queryFn: () => WholesaleService.conversations(ws.id),
    enabled: !!user,
    refetchInterval: 5000,
    refetchOnWindowFocus: "always",
  });
  const [search, setSearch] = useState(""),
    [selected, setSelected] = useState<string | null>(null);
  const rows = conversations.data ?? [];
  const open = rows.find((row) => `${row.buyerId}:${row.supplierId}` === selected);
  const filtered = rows.filter((row) =>
    `${row.name} ${row.last}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );
  return (
    <div className="space-y-4">
      <SectionHeader
        title="Messages"
        subtitle="Conversations with your pharmacies and suppliers. Open a chat to reply and see live activity."
      />
      {conversations.error && (
        <p role="alert">
          {errorText(conversations.error)}{" "}
          <button className={ghostBtn} onClick={() => void conversations.refetch()}>
            Retry conversations
          </button>
        </p>
      )}
      <section aria-label="Business conversations" className={`${cardCls} p-3 max-w-3xl`}>
        <label className="block text-sm font-semibold">
          Search conversations
          <input
            className={`${inputCls} mt-1`}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Business or message"
          />
        </label>
        {conversations.isPending ? (
          <Empty>Loading conversations…</Empty>
        ) : !conversations.error && filtered.length === 0 ? (
          <Empty>
            {rows.length
              ? "No conversations match your search."
              : "No conversations yet. Start a chat from a supplier or an order."}
          </Empty>
        ) : null}
        <ul className="divide-y divide-slate-100 mt-2">
          {filtered.map((row) => (
            <li key={`${row.buyerId}:${row.supplierId}`}>
              <button
                aria-label={`Open conversation with ${row.name}`}
                className="w-full text-left py-4 px-2 hover:bg-slate-50 rounded-lg flex gap-3 items-start"
                onClick={() => setSelected(`${row.buyerId}:${row.supplierId}`)}
              >
                <MessageCircle className="w-5 h-5 text-blue-600 shrink-0 mt-1" />
                {(() => {
                  const count =
                    unread.data?.conversations.find(
                      (item) =>
                        item.buyerId === row.buyerId &&
                        item.supplierId === row.supplierId &&
                        item.side === row.side,
                    )?.unread ?? 0;
                  return count > 0 ? (
                    <span
                      aria-label={`${count} unread messages from ${row.name}`}
                      className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-bold text-white"
                    >
                      {count > 99 ? "99+" : count}
                    </span>
                  ) : null;
                })()}
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{row.name}</span>
                  <span className="block text-xs text-slate-500 truncate">{row.last}</span>
                  <span className="text-[10px] text-slate-400">
                    {row.side === "buyer" ? "Your purchases" : "Customer orders"}
                  </span>
                </span>
                {row.at && (
                  <time className="text-[10px] text-slate-400 shrink-0" dateTime={row.at}>
                    {new Date(row.at).toLocaleString()}
                  </time>
                )}
              </button>
            </li>
          ))}
        </ul>
      </section>
      {open && (
        <WholesaleChat
          buyerId={open.buyerId}
          supplierId={open.supplierId}
          side={open.side}
          myName={ws.name}
          partnerName={open.name}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
