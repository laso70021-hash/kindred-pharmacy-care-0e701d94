import { useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { WorkspaceHeaderActionsContext } from "./workspace-header-context";

/** Page actions live beside the global shift, notifications and profile controls. */
export function WorkspaceHeaderActions({ children }: { children: ReactNode }) {
  const host = useContext(WorkspaceHeaderActionsContext);
  return host ? createPortal(children, host) : <div className="sales-page-topbar">{children}</div>;
}
