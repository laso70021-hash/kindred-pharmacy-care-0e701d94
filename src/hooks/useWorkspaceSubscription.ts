import { useEffect, useState } from "react";
import { effectiveStatus } from "@/lib/billing";
import type { Workspace } from "@/lib/pharmacy-types";

/** Keep an open workspace in sync with its trial/paid deadline. SQL remains authoritative. */
export function useWorkspaceSubscription(workspace: Workspace): Workspace {
  const { status: storedStatus, trial_ends_at, subscription_ends_at } = workspace;
  const [status, setStatus] = useState(storedStatus);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      const current = effectiveStatus({
        status: storedStatus,
        trial_ends_at,
        subscription_ends_at,
      });
      setStatus(current);
      const end = Date.parse(
        (current === "trial"
          ? trial_ends_at
          : current === "active"
            ? subscription_ends_at
            : null) ?? "",
      );
      if (Number.isFinite(end) && end > Date.now())
        timer = setTimeout(refresh, Math.min(Math.max(1, end - Date.now()), 2147483647));
    };
    refresh();
    return () => clearTimeout(timer);
  }, [storedStatus, trial_ends_at, subscription_ends_at]);
  return status === workspace.status ? workspace : { ...workspace, status };
}
