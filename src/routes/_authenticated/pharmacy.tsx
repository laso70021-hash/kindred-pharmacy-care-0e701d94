import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cachedWorkspace } from "@/lib/offline-prepare";
import { useAuth } from "@/hooks/useAuth";
import { WorkspaceService } from "@/lib/pharmacy-service";
import { PharmacyWorkspace } from "@/components/workspace/PharmacyWorkspace";
import { Button } from "@/components/ui/button";
import { businessHostSlug } from "@/lib/business-domain";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/pharmacy")({
  head: () => ({
    meta: [
      { title: "Pharmacy Dashboard | Afyadawa" },
      {
        name: "description",
        content:
          "Run your pharmacy: branches, staff roles, stock with photos, expenses and profit.",
      },
      { property: "og:title", content: "Pharmacy Dashboard | Afyadawa" },
      {
        property: "og:description",
        content: "Branches, staff, inventory and profit for your pharmacy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { id?: string } =>
    typeof s["id"] === "string" ? { id: s["id"] } : {},
  component: PharmacyPage,
});

const refreshGraceMs = 90_000;

function temporaryFailure(error: unknown) {
  if (!(error instanceof Error)) return false;
  const code = (error as Error & { code?: string }).code;
  return code
    ? [
        "NATIVE_CONNECTION_FAILED",
        "CONNECT_TIMEOUT",
        "CONNECTION_CLOSED",
        "57014",
        "ETIMEDOUT",
        "ECONNRESET",
      ].includes(code)
    : error.name === "TimeoutError" || /signal timed out/i.test(error.message);
}

function PharmacyPage() {
  const { user, isSuperAdmin, isLoading, signOut } = useAuth();
  const { id } = Route.useSearch();
  const navigate = useNavigate();
  const userId = user?.id ?? "";
  const qc = useQueryClient();
  const hostSlug = businessHostSlug(window.location.hostname);
  const directoryKey = ["workspaces", userId, isSuperAdmin] as const;
  const {
    data: workspace,
    isLoading: wsLoading,
    isFetching,
    dataUpdatedAt,
    error: workspaceError,
    refetch,
  } = useQuery({
    queryKey: [...directoryKey, "active", id ?? null, hostSlug],
    queryFn: () => WorkspaceService.openWorkspace(userId, isSuperAdmin, id, hostSlug),
    initialData: () => {
      if (!userId || navigator.onLine) return undefined;
      return cachedWorkspace(qc, directoryKey, id, hostSlug);
    },
    enabled: Boolean(userId) && !isLoading,
    staleTime: 15000,
    retry: (attempt, error) => attempt < 2 && temporaryFailure(error),
    retryDelay: (attempt) => Math.min(750 * 2 ** attempt, 3000),
    refetchInterval: 30000,
  });
  const ws = workspace?.ws;
  const interrupted = temporaryFailure(workspaceError);
  // Only an already mounted, verified workspace can survive a failed refresh.
  // A denied session must not reappear if the next request times out.
  const [verified, setVerified] = useState<typeof workspace>();
  useEffect(() => {
    if (!interrupted || isLoading || !ws) {
      setVerified(workspaceError || isLoading || !ws ? undefined : workspace);
      return;
    }
    const remaining = Math.max(0, dataUpdatedAt + refreshGraceMs - Date.now());
    const timer = window.setTimeout(() => setVerified(undefined), remaining);
    return () => window.clearTimeout(timer);
  }, [workspace, ws, interrupted, workspaceError, isLoading, dataUpdatedAt]);

  if (isLoading || wsLoading)
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen flex items-center justify-center gap-3 text-sm font-semibold text-slate-500"
      >
        <Loader2
          aria-hidden="true"
          className="h-5 w-5 animate-spin text-blue-600 motion-reduce:animate-none"
        />
        <span>Loading pharmacy…</span>
      </div>
    );
  if (
    workspaceError &&
    (!ws || !interrupted || verified !== workspace || Date.now() - dataUpdatedAt >= refreshGraceMs)
  )
    return (
      <div
        role="alert"
        className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <h1 className="font-bold">Business data could not be loaded</h1>
        <p>
          {interrupted
            ? "The connection to your business was interrupted. Check your connection and try again."
            : workspaceError instanceof Error
              ? workspaceError.message
              : "Please check your connection."}
        </p>
        <Button onClick={() => void refetch()}>Try again</Button>
        <Link to="/account">My Account</Link>
      </div>
    );
  if (!ws)
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-sm text-slate-600 p-6 text-center">
        <p>
          {id
            ? "Access denied. This business is not available to your account."
            : "You don’t belong to a pharmacy yet. Register one, or accept a staff invitation from your account page."}
        </p>
        <Link
          to="/account"
          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
        >
          Go to My Account
        </Link>
      </div>
    );
  return (
    <div className="relative">
      {workspaceError && (
        <div
          role="status"
          className="flex items-center justify-center gap-3 bg-amber-50 px-3 py-2 text-sm text-amber-950"
        >
          <span>Couldn’t refresh business data. Showing the last update.</span>
          <button
            type="button"
            className="font-semibold underline"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {isFetching ? "Reconnecting…" : "Retry now"}
          </button>
        </div>
      )}
      <PharmacyWorkspace
        key={`${userId}:${ws.id}:${ws.role}:${ws.assigned_branch_ids?.join(",") ?? "all"}:${ws.access?.revision ?? ""}`}
        ws={ws}
        all={workspace.choices}
        userId={userId}
        onSwitch={(nid) => navigate({ to: "/pharmacy", search: { id: nid } })}
        onSignOut={() => void signOut()}
      />
    </div>
  );
}
