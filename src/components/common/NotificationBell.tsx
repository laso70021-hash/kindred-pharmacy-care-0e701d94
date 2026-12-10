import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { NotificationService } from "@/lib/pharmacy-service";
import { useAuth } from "@/hooks/useAuth";
import { useRealtimeNotifications } from "@/hooks/useRealtimeNotifications";

export interface ExtraNotice {
  id: string;
  kind: "warning" | "info";
  title: string;
  body?: string;
  link?: string;
}
export interface IncomingOrderNotice {
  count: number;
  onOpen: () => void;
  onClear?: () => Promise<void>;
}

const ICON = { success: CheckCircle2, warning: AlertTriangle, info: Info } as Record<
  string,
  typeof Info
>;
const TONE = {
  success: "text-emerald-600",
  warning: "text-amber-600",
  info: "text-blue-600",
} as Record<string, string>;

export function NotificationBell({
  extra = [],
  incomingOrders,
  unreadMessages,
}: {
  extra?: ExtraNotice[];
  incomingOrders?: IncomingOrderNotice | undefined;
  unreadMessages?: { count: number; onOpen: () => void } | undefined;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  useRealtimeNotifications(user?.id);
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false),
    [actionError, setActionError] = useState("");
  const [dismissed, setDismissed] = useState<{ user: string; keys: string[] }>({
    user: "",
    keys: [],
  });
  const ref = useRef<HTMLDivElement>(null);
  const { data: items = [] } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: () => NotificationService.list(),
    enabled: !!user,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  useEffect(() => {
    let keys: string[] = [];
    try {
      const value = JSON.parse(
        localStorage.getItem(`notification-extras:${user?.id ?? ""}`) ?? "[]",
      );
      if (Array.isArray(value))
        keys = value.filter((key): key is string => typeof key === "string");
    } catch {}
    setDismissed({ user: user?.id ?? "", keys });
  }, [user?.id]);
  const extraKey = (notice: ExtraNotice) => JSON.stringify([notice.id, notice.title, notice.body]);
  const visibleExtra = extra.filter(
    (notice) => dismissed.user !== user?.id || !dismissed.keys.includes(extraKey(notice)),
  );
  const dismissExtra = (notices: ExtraNotice[]) => {
    const keys = [
      ...new Set([
        ...(dismissed.user === user?.id ? dismissed.keys : []),
        ...notices.map(extraKey),
      ]),
    ].slice(-100);
    setDismissed({ user: user?.id ?? "", keys });
    try {
      localStorage.setItem(`notification-extras:${user?.id ?? ""}`, JSON.stringify(keys));
    } catch {}
  };
  const visibleItems = items.filter((n) => !n.read_at);
  const unread = visibleItems.length + visibleExtra.length;
  const badgeCount = (incomingOrders?.count ?? 0) + (unreadMessages?.count ?? 0) + unread;
  const badgeLabel = [
    incomingOrders?.count ? `${incomingOrders.count} incoming pharmacy orders` : "",
    unreadMessages?.count ? `${unreadMessages.count} unread messages` : "",
    unread ? `${unread} unread notifications` : "",
  ]
    .filter(Boolean)
    .join(", ");
  const go = async (id: string | null, link?: string | null) => {
    setWorking(true);
    setActionError("");
    try {
      if (id) {
        await NotificationService.markRead(id);
        await qc.invalidateQueries({ queryKey: ["notifications"] });
      }
      if (link) window.location.assign(link);
    } catch {
      setActionError("Could not dismiss this notification. Please try again.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        aria-label="Notifications"
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
      >
        <Bell className="w-4 h-4" />
        {badgeCount > 0 && (
          <span
            aria-label={badgeLabel}
            className="absolute top-1 right-1 min-w-4 h-4 px-1 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center"
          >
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 max-h-[70vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-2xl z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <span className="font-black text-sm text-slate-900">Notifications</span>
            <button
              disabled={working}
              className="text-[11px] font-bold text-blue-600 inline-flex items-center gap-1"
              onClick={async () => {
                setWorking(true);
                setActionError("");
                try {
                  await NotificationService.markAllRead();
                  await incomingOrders?.onClear?.();
                  dismissExtra(extra);
                  await qc.invalidateQueries({ queryKey: ["notifications"] });
                } catch {
                  setActionError("Could not clear notifications. Please try again.");
                } finally {
                  setWorking(false);
                }
              }}
            >
              <CheckCheck className="w-3.5 h-3.5" /> {working ? "Clearing…" : "Clear notifications"}
            </button>
          </div>
          {actionError && (
            <p role="alert" className="p-3 text-xs text-red-700">
              {actionError}
            </p>
          )}
          {!!incomingOrders?.count && (
            <button
              disabled={working}
              className="w-full text-left px-4 py-3 border-b border-slate-100 bg-blue-50 hover:bg-blue-100"
              onClick={async () => {
                setWorking(true);
                setActionError("");
                try {
                  await incomingOrders.onClear?.();
                  setOpen(false);
                  incomingOrders.onOpen();
                } catch {
                  setActionError("Could not dismiss order alerts. Please try again.");
                } finally {
                  setWorking(false);
                }
              }}
            >
              <span className="block text-sm font-bold text-blue-800">
                Incoming pharmacy orders ({incomingOrders.count})
              </span>
              <span className="block text-xs text-blue-700">
                Open customer orders · New orders and updates
              </span>
            </button>
          )}
          {!!unreadMessages?.count && (
            <button
              className="w-full text-left px-4 py-3 border-b border-slate-100 bg-blue-50 hover:bg-blue-100"
              onClick={() => {
                setOpen(false);
                unreadMessages.onOpen();
              }}
            >
              <span className="block text-sm font-bold text-blue-800">
                Unread messages ({unreadMessages.count})
              </span>
              <span className="block text-xs text-blue-700">Open Messages to view and reply</span>
            </button>
          )}
          {!incomingOrders?.count && !unreadMessages?.count && unread === 0 && (
            <p className="text-xs text-slate-400 text-center py-8">You're all caught up.</p>
          )}
          {[
            ...visibleExtra.map((e) => ({
              ...e,
              read_at: null as string | null,
              created_at: "",
              body: e.body ?? null,
              link: e.link ?? null,
              local: true,
            })),
            ...visibleItems.map((n) => ({ ...n, local: false })),
          ].map((n) => {
            const I = ICON[n.kind] || Info;
            return (
              <button
                key={n.id}
                disabled={working}
                onClick={() => {
                  if (n.local) {
                    const notice = extra.find((e) => e.id === n.id);
                    if (notice) dismissExtra([notice]);
                  }
                  void go(n.local ? null : n.id, n.link);
                }}
                className="w-full text-left px-4 py-3 flex gap-3 border-b border-slate-50 hover:bg-slate-50"
              >
                <I className={`w-4 h-4 mt-0.5 shrink-0 ${TONE[n.kind] || "text-blue-600"}`} />
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-900">{n.title}</span>
                  {n.body && (
                    <span className="block text-[11px] text-slate-500 truncate">{n.body}</span>
                  )}
                  {n.created_at && (
                    <span className="block text-[10px] text-slate-400 mt-0.5">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
