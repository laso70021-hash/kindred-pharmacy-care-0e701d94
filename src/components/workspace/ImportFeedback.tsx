import { useEffect, useRef, type RefObject } from "react";

export function ImportFeedback({
  message,
  tone,
  reveal = true,
  focusTarget,
}: {
  message: string;
  tone: "info" | "success" | "error";
  reveal?: boolean;
  focusTarget?: RefObject<HTMLElement | null> | undefined;
}) {
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!message || !reveal) return;
    const target = focusTarget?.current ?? result.current;
    target?.scrollIntoView?.({ block: "center", behavior: "smooth" });
    target?.focus({ preventScroll: true });
  }, [message, reveal, focusTarget]);
  if (!message) return null;
  return (
    <div
      ref={result}
      role={tone === "error" ? "alert" : "status"}
      tabIndex={-1}
      aria-live={tone === "error" ? "assertive" : "polite"}
      className={`rounded-xl border p-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
        tone === "success"
          ? "border-emerald-300 bg-emerald-50 text-emerald-950"
          : tone === "error"
            ? "border-rose-300 bg-rose-50 text-rose-950"
            : "border-blue-200 bg-blue-50 text-blue-950"
      }`}
    >
      <p className="font-bold">
        {tone === "success"
          ? "Import successful"
          : tone === "error"
            ? "Import needs attention"
            : "Import update"}
      </p>
      <p className="mt-1 whitespace-pre-line break-words">{message}</p>
    </div>
  );
}
