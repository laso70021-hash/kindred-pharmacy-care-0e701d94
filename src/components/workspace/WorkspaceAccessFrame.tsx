import type { ReactNode } from "react";
/** An expired workspace stays visible; renewal remains outside this disabled area. */
export function WorkspaceAccessFrame({
  expired,
  children,
}: {
  expired: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset
      disabled={expired}
      aria-label={expired ? "Expired dashboard — read only" : "Business workspace"}
      className={`min-w-0 space-y-4 ${expired ? "grayscale opacity-60" : ""}`}
    >
      {children}
    </fieldset>
  );
}
