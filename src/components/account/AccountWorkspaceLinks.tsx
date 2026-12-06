import { Link } from "@tanstack/react-router";
import type { Workspace } from "@/lib/pharmacy-types";
import { useWorkspaceSubscription } from "@/hooks/useWorkspaceSubscription";
function DashboardLink({ workspace }: { workspace: Workspace }) {
  const ws = useWorkspaceSubscription(workspace),
    expired = ws.status === "expired";
  return (
    <div
      className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${expired ? "border-slate-200 bg-slate-100 text-slate-500" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}
    >
      <div className="text-sm font-bold">
        {ws.name}
        <p className="text-xs font-normal">
          {expired
            ? "Subscription expired · dashboard available read-only"
            : "Your dashboard remains available during your trial and payment review."}
        </p>
      </div>
      <Link
        to="/pharmacy"
        search={{ id: ws.id }}
        className={`px-4 py-2 rounded-xl text-white text-xs font-bold whitespace-nowrap ${expired ? "bg-slate-500" : "bg-emerald-600 hover:bg-emerald-700"}`}
      >
        {expired
          ? "View dashboard (read-only)"
          : ws.business_type === "supplier"
            ? "Open Supplier Dashboard"
            : "Open Pharmacy Dashboard"}
      </Link>
    </div>
  );
}
export function AccountWorkspaceLinks({ workspaces }: { workspaces: Workspace[] }) {
  return (
    <>
      {workspaces
        .filter((ws) => ws.role !== "admin" && ws.status !== "rejected")
        .map((ws) => (
          <DashboardLink workspace={ws} key={ws.id} />
        ))}
    </>
  );
}
