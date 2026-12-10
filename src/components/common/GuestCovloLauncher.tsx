import { useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { useFloatingPosition } from "@/hooks/useFloatingPosition";
import { CovloAvatar } from "@/components/workspace/CovloAvatar";
export function GuestCovloLauncher() {
  const { user, isLoading } = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return user || isLoading || pathname.startsWith("/track/") ? null : (
    <GuestHelp formPage={pathname === "/auth" || pathname === "/reset-password"} />
  );
}
function GuestHelp({ formPage }: { formPage: boolean }) {
  const [open, setOpen] = useState(false),
    floating = useFloatingPosition();
  return (
    <div
      className={`fixed right-5 z-50 print:hidden ${formPage ? "top-4" : "bottom-5"}`}
      style={
        floating.position
          ? { left: floating.position.x, top: floating.position.y, right: "auto", bottom: "auto" }
          : undefined
      }
    >
      {open && (
        <section
          aria-label="Afyadawa visitor help"
          className="fixed bottom-24 right-3 w-[min(360px,calc(100vw-1.5rem))] max-h-[calc(100dvh-7rem)] overflow-auto rounded-2xl bg-white border p-5 shadow-xl text-slate-900 space-y-3"
        >
          <div className="flex justify-between items-center">
            <strong>Welcome to Afyadawa</strong>
            <button aria-label="Close visitor help" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>
          <p className="text-sm">
            Manage your pharmacy or supplier business, inventory, purchasing and sales in one
            workspace.
          </p>
          <p className="text-sm">Sign in to use Covlo AI with your business records.</p>
          <div className="flex flex-wrap gap-2 text-sm">
            <a href="/auth" className="rounded-lg bg-blue-600 px-3 py-2 text-white">
              Sign in
            </a>
            <a href="/auth?mode=signup" className="rounded-lg border px-3 py-2">
              Register a business
            </a>
            <a href="/guide" className="rounded-lg border px-3 py-2">
              Read the guide
            </a>
          </div>
        </section>
      )}
      <button
        aria-label={open ? "Close visitor help" : "Open visitor help"}
        title="Drag to move; use arrow keys when focused"
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={floating.onPointerDown}
        onPointerMove={floating.onPointerMove}
        onPointerUp={floating.onPointerUp}
        onPointerCancel={floating.onPointerCancel}
        onKeyDown={floating.onKeyDown}
        onClick={() => {
          if (!floating.consumeDragClick()) setOpen((v) => !v);
        }}
        className="touch-none select-none cursor-grab active:cursor-grabbing ml-auto flex items-center justify-center w-14 h-14 rounded-full bg-blue-600 shadow-xl"
      >
        <CovloAvatar className="w-12 h-12" />
      </button>
    </div>
  );
}
