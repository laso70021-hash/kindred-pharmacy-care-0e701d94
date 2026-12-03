import { useEffect, useRef, useState } from "react";

type Preferences = Record<string, boolean>;
function read(key: string, fallback: Preferences): Preferences {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return fallback;
    return Object.fromEntries(
      Object.entries(value).filter(([, open]) => typeof open === "boolean"),
    );
  } catch {
    return fallback;
  }
}
function save(key: string, expanded: Preferences) {
  try {
    localStorage.setItem(key, JSON.stringify(expanded));
  } catch {
    /* Navigation still works when browser storage is unavailable. */
  }
}

/** One shared state for the desktop rail and mobile drawer, scoped to this user and business. */
export function useSidebarGroups(
  userId: string,
  businessId: string,
  activePage: string,
  activeGroup?: string,
) {
  const key = `afyadawa:sidebar-groups:v1:${userId}:${businessId}`;
  const [state, setState] = useState<{ key: string; expanded: Preferences }>({ key, expanded: {} });
  const current = useRef(state);
  useEffect(() => {
    const expanded = read(key, current.current.key === key ? current.current.expanded : {});
    if (activeGroup) expanded[activeGroup] = true;
    const next = { key, expanded };
    current.current = next;
    setState(next);
    save(key, expanded);
  }, [key, activePage, activeGroup]);
  return {
    isExpanded: (group: string) => state.key !== key || state.expanded[group] !== false,
    setExpanded: (group: string, open: boolean) => {
      const previous = current.current.key === key ? current.current.expanded : read(key, {});
      const next = { key, expanded: { ...previous, [group]: open } };
      current.current = next;
      setState(next);
      save(key, next.expanded);
    },
  };
}
