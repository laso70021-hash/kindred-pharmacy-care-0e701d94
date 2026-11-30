import { useEffect, useRef, useState, type PointerEvent, type KeyboardEvent } from "react";

const KEY = "afyadawa-floating-assistant-position";
const SIZE = 56;
const GAP = 12;
type Position = { x: number; y: number };
const clamp = (p: Position): Position => ({
  x: Math.max(GAP, Math.min(p.x, window.innerWidth - SIZE - GAP)),
  y: Math.max(GAP, Math.min(p.y, window.innerHeight - SIZE - GAP)),
});

/** Shared floating-action behavior: mouse, touch and keyboard, bounded to the viewport. */
export function useFloatingPosition() {
  const [position, setPosition] = useState<Position | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; start: Position; moved: boolean } | null>(
    null,
  );
  const suppressClick = useRef(false);
  const save = (p: Position) => {
    const next = clamp(p);
    setPosition(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* Storage is optional. */
    }
  };
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(KEY) || "null") as Position | null;
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) setPosition(clamp(p));
    } catch {
      /* Keep the default corner if storage is unavailable. */
    }
    const resize = () => setPosition((p) => (p ? clamp(p) : p));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return {
    position,
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (!e.isPrimary || e.button !== 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      suppressClick.current = false;
      drag.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        start: { x: rect.left, y: rect.top },
        moved: false,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLButtonElement>) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x,
        dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 6) return;
      d.moved = true;
      setPosition(clamp({ x: d.start.x + dx, y: d.start.y + dy }));
    },
    onPointerUp(e: PointerEvent<HTMLButtonElement>) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      suppressClick.current = d.moved;
      if (d.moved) save({ x: d.start.x + e.clientX - d.x, y: d.start.y + e.clientY - d.y });
      drag.current = null;
    },
    onPointerCancel() {
      drag.current = null;
      suppressClick.current = true;
    },
    onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
      const directions: Record<string, [number, number]> = {
        ArrowLeft: [-20, 0],
        ArrowRight: [20, 0],
        ArrowUp: [0, -20],
        ArrowDown: [0, 20],
      };
      const delta = directions[e.key];
      if (!delta) return;
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      save({ x: rect.left + delta[0], y: rect.top + delta[1] });
    },
    consumeDragClick() {
      const suppressed = suppressClick.current;
      suppressClick.current = false;
      return suppressed;
    },
  };
}
