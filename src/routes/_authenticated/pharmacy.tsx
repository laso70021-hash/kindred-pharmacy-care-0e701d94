import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { WorkspaceService } from "@/lib/pharmacy-service";
import { PharmacyWorkspace } from "@/components/workspace/PharmacyWorkspace";
import { AdminBusinessForm } from "@/components/workspace/AdminBusinessForm";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { businessHostSlug } from '@/lib/business-domain';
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

function PharmacyPage() {
  const [registering, setRegistering] = useState(false);
  const { user, isSuperAdmin, isLoading, signOut } = useAuth();
  const { id } = Route.useSearch();
  const navigate = useNavigate();
  const userId = user?.id ?? "";
  const {
    data: list,
    isLoading: wsLoading,
    error: workspaceError,
    refetch,
  } = useQuery({
    queryKey: ["workspaces", userId, isSuperAdmin],
    queryFn: () => WorkspaceService.listWorkspaces(userId, isSuperAdmin),
    enabled: Boolean(userId) && !isLoading,
    refetchInterval: 30000,
  });
  const hostSlug=businessHostSlug(window.location.hostname);
  const pharmacies = hostSlug?(list??[]).filter(w=>w.business_subdomain===hostSlug):(list??[]);
  const ws = id
    ? pharmacies.find((w) => w.id === id)
    : (pharmacies.find((w) => w.role !== "admin") ?? pharmacies[0]);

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
  if (workspaceError)
    return (
      <div
        role="alert"
        className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <h1 className="font-bold">Business data could not be loaded</h1>
        <p>
          {workspaceError instanceof Error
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
  const adminView = isSuperAdmin && ws.role === "admin";
  return (
    <div className="relative">
      {isSuperAdmin && !adminView && (
        <div className="absolute bottom-16 left-3 z-20">
          <Button size="sm" onClick={() => setRegistering(true)}>
            Register pharmacy
          </Button>
        </div>
      )}
      {registering && (
        <AdminBusinessForm
          onClose={() => setRegistering(false)}
          onCreated={() => {
            setRegistering(false);
            void navigate({ to: "/admin" });
          }}
        />
      )}
      <PharmacyWorkspace
        key={`${userId}:${ws.id}:${ws.role}:${ws.assigned_branch_ids?.join(",") ?? "all"}:${ws.access?.revision ?? ""}`}
        ws={ws}
        all={adminView ? [ws] : pharmacies.filter((w) => w.role !== "admin")}
        userId={userId}
        onSwitch={(nid) => navigate({ to: "/pharmacy", search: { id: nid } })}
        onSignOut={() => void signOut()}
      />
    </div>
  );
}
