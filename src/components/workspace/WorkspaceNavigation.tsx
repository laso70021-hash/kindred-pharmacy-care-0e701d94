import { useEffect, useId, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronDown } from "lucide-react";
import { WORKSPACE_ICONS } from "./workspace-icons";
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
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const currentGroup = items.find((n) => n.id === active)?.s;
  useEffect(() => {
    if (currentGroup) setOpen((old) => ({ ...old, [currentGroup]: true }));
  }, [currentGroup, collapsed]);
  const groups = [...new Set(items.map((n) => n.s))];
  return (
    <nav
      aria-label="Workspace navigation"
      className={`${collapsed ? "p-2" : "p-3"} space-y-1 flex-1 min-h-0 overflow-y-auto overscroll-contain`}
    >
      {groups.map((group, index) => {
        const members = items.filter((n) => n.s === group),
          expanded = open[group] === true;
        const controls = `${id}-group-${index}`,
          pinned = group === "Workspace";
        return (
          <div key={group} className="space-y-1">
            {!pinned && !collapsed && (
              <button
                type="button"
                data-navigation-toggle="true"
                className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-blue-400"
                aria-controls={controls}
                aria-expanded={expanded}
                onClick={() => setOpen((old) => ({ ...old, [group]: !expanded }))}
              >
                {group}
                <ChevronDown
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 transition-transform ${expanded ? "" : "-rotate-90"}`}
                />
              </button>
            )}
            <div
              id={controls}
              hidden={!collapsed && !pinned && !expanded}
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
                    type="button"
                    aria-label={n.label}
                    aria-current={active === n.id ? "page" : undefined}
                    title={collapsed ? n.label : undefined}
                    onClick={() => onNavigate(n.id)}
                    className={`relative w-full flex items-center gap-3 py-2.5 rounded-xl text-sm font-semibold ${collapsed ? "justify-center px-2" : "px-3"} ${active === n.id ? "bg-blue-600 text-white" : "hover:bg-slate-800 hover:text-white"}`}
                  >
                    <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />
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
    </nav>
  );
}
