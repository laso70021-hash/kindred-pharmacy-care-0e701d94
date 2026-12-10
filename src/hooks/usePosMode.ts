import { useEffect, useState } from "react";
/** Mode changes only the frame: the sale component stays mounted and retains its cart. */
export function usePosMode(tab: string) {
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (tab !== "pos") setFocused(false);
  }, [tab]);
  useEffect(() => {
    if (!focused) return;
    const exit = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector('[role="dialog"][aria-modal="true"]')
      )
        setFocused(false);
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [focused]);
  return { focused: focused && tab === "pos", toggle: () => setFocused((value) => !value) };
}
