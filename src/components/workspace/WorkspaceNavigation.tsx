import { useEffect, useId, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ChevronDown,
  Search,
  X,
  Wallet,
  ChartNoAxesColumn,
  Settings,
  Box,
  ShoppingCart,
  MessagesSquare,
  Store,
  CreditCard,
} from "lucide-react";
import { WORKSPACE_ICONS } from "./workspace-icons";
const GROUP_ICONS: Record<string, LucideIcon> = {
  Sales: CreditCard,
  Purchasing: ShoppingCart,
  Inventory: Box,
  Accounting: Wallet,
  Reports: ChartNoAxesColumn,
  Settings,
  Communication: MessagesSquare,
};
export interface WorkspaceNavigationItem {
  id: string;
  s: string;
  label: string;
  Icon: LucideIcon;
}

export function WorkspaceNavigation({
  items,
  active,
  collapsed,
  onNavigate,
  badges = {},
}: {
  items: readonly WorkspaceNavigationItem[];
  active: string;
  collapsed: boolean;
  onNavigate: (id: string) => void;
  badges?: Record<string, { count: number; label: string }>;
}) {
  const id = useId();
  const search = useRef<HTMLInputElement>(null);
  const onlyResult = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const term = collapsed ? "" : query.trim().toLowerCase();
  const visible = term
    ? items.filter((item) =>
        term.split(/\s+/).every((word) => (item.s + " " + item.label).toLowerCase().includes(word)),
      )
    : items;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const currentGroup = items.find((n) => n.id === active)?.s;
  useEffect(() => {
    if (currentGroup)
      setOpen((old) => (old[currentGroup] ? old : { ...old, [currentGroup]: true }));
    setQuery("");
  }, [active, currentGroup, collapsed]);
  const activeVisible = collapsed || currentGroup === "Workspace" || !!open[currentGroup ?? ""];
  useEffect(() => {
    const container = list.current;
    if (!container) return;
    if (term) {
      container.scrollTop = 0;
      return;
    }
    if (!activeVisible) return;
    const page = container.querySelector('[aria-current="page"]');
    if (!page) return;
    const bounds = container.getBoundingClientRect();
    const row = page.getBoundingClientRect();
    if (row.top < bounds.top) container.scrollTop += row.top - bounds.top;
    else if (row.bottom > bounds.bottom) container.scrollTop += row.bottom - bounds.bottom;
  }, [active, activeVisible, collapsed, term]);
  const groups = [...new Set(visible.map((n) => n.s))];
  function choose(destination: string) {
    setQuery("");
    onNavigate(destination);
  }
  return (
    <nav aria-label="Workspace navigation" className="flex min-h-0 flex-1 flex-col">
      {!collapsed && (
        <div className="relative mx-4 mb-2 flex items-center rounded-lg border border-white/10 bg-white/[.025] focus-within:border-violet-400">
          <Search aria-hidden="true" className="ml-3 size-4 shrink-0 text-slate-400" />
          <input
            ref={search}
            aria-label="Search workspace pages"
            placeholder="Find a page…"
            className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape" && query) {
                e.preventDefault();
                e.stopPropagation();
                setQuery("");
              }
              if (term && e.key === "Enter" && visible.length === 1) {
                e.preventDefault();
                // Use the same click path so the mobile drawer also closes.
                onlyResult.current?.click();
              }
            }}
          />
          {query && (
            <button
              type="button"
              data-navigation-toggle="true"
              aria-label="Clear page search"
              className="p-2 text-slate-300 hover:text-white"
              onClick={() => {
                setQuery("");
                search.current?.focus();
              }}
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      )}
      <div
        ref={list}
        className={`${collapsed ? "p-2" : "px-4 py-1"} space-y-1 min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:#475569_transparent]`}
      >
        {term && !visible.length && (
          <p role="status" className="p-3 text-sm text-slate-400">
            No matching pages
          </p>
        )}
        {groups.map((group, index) => {
          const GroupIcon = GROUP_ICONS[group] ?? Store;
          const members = visible.filter((n) => n.s === group),
            expanded = open[group] === true;
          const controls = `${id}-group-${index}`,
            pinned = group === "Workspace";
          return (
            <div key={group} className="space-y-1">
              {term && !pinned && (
                <p className="px-3 pt-2 text-xs font-semibold text-slate-400">{group}</p>
              )}
              {!term && !pinned && !collapsed && (
                <button
                  type="button"
                  data-navigation-toggle="true"
                  className={`flex min-h-[clamp(40px,6dvh,52px)] w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-violet-400 ${currentGroup === group ? "bg-white/5 text-violet-200" : "text-slate-100"}`}
                  aria-controls={controls}
                  aria-expanded={expanded}
                  onClick={() => setOpen((old) => ({ ...old, [group]: !expanded }))}
                >
                  <GroupIcon
                    aria-hidden="true"
                    className="size-[18px] shrink-0"
                    strokeWidth={1.6}
                  />
                  <span className="flex-1">{group}</span>
                  {!expanded &&
                    members.some((item) => item.id === "orders") &&
                    !!badges["orders"]?.count && (
                      <span
                        aria-label={badges["orders"].label}
                        className="rounded-full bg-red-500 px-1.5 py-0.5 text-xs font-bold text-white"
                      >
                        {badges["orders"].count > 99 ? "99+" : badges["orders"].count}
                      </span>
                    )}
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 transition-transform ${expanded ? "" : "-rotate-90"}`}
                  />
                </button>
              )}
              <div
                id={controls}
                hidden={!term && !collapsed && !pinned && !expanded}
                role="group"
                aria-label={group}
                className="space-y-1"
              >
                {members.map((n) => {
                  const Icon = WORKSPACE_ICONS[n.id] ?? n.Icon,
                    badge = badges[n.id];
                  return (
                    <button
                      key={n.id}
                      ref={term && visible.length === 1 ? onlyResult : undefined}
                      type="button"
                      aria-label={n.label}
                      aria-current={active === n.id ? "page" : undefined}
                      title={collapsed ? n.label : undefined}
                      onClick={() => choose(n.id)}
                      className={`relative w-full flex items-center gap-3 py-2 rounded-lg text-left font-medium focus-visible:outline-2 focus-visible:outline-violet-400 ${pinned ? "min-h-[clamp(40px,6dvh,52px)] text-sm" : "min-h-10 text-[13px]"} ${collapsed ? "justify-center px-2" : pinned ? "px-3" : "pl-5 pr-2"} ${active === n.id ? "bg-[#523bd4] text-white shadow-sm" : "hover:bg-white/10 hover:text-white"}`}
                    >
                      <Icon
                        aria-hidden="true"
                        strokeWidth={1.6}
                        className={`shrink-0 ${pinned ? "size-[18px]" : "size-4"}`}
                      />
                      <span className={collapsed ? "sr-only" : ""}>{n.label}</span>
                      {badge && badge.count > 0 && (
                        <span
                          aria-label={badge.label}
                          className={`${collapsed ? "absolute right-0 top-0" : "ml-auto"} min-w-5 rounded-full bg-red-500 px-1.5 py-0.5 text-center text-[10px] font-bold text-white`}
                        >
                          {badge.count > 99 ? "99+" : badge.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </nav>
  );
}
