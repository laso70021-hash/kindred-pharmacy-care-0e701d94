import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PharmacyService } from "@/lib/pharmacy-service";
import { canManageSubscription } from "@/lib/dashboard-roles";
import type { Workspace } from "@/lib/pharmacy-types";
import { PaymentProofForm } from "@/components/registration/PaymentProofForm";
import { Modal } from "./ws-ui";

export function WorkspaceSubscriptionCheckout({
  ws,
  userId,
  onClose,
}: {
  ws: Workspace;
  userId: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const allowed = canManageSubscription(ws.role, ws.access?.permissions);
  const plans = useQuery({
    queryKey: ["subscription-plans"],
    queryFn: () => PharmacyService.getPlans(),
    enabled: allowed,
  });
  return (
    <Modal contained title="Complete subscription payment" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        <p className="text-sm text-slate-600">
          Your dashboard stays available while payment is reviewed. A valid trial continues until
          its end date.
        </p>
        {!allowed ? (
          <p role="alert">Only an authorized billing user can submit payment proof.</p>
        ) : plans.isPending ? (
          <p role="status">Loading payment options…</p>
        ) : plans.isError ? (
          <p role="alert">
            Payment options could not be loaded. Close checkout to continue using your dashboard.
          </p>
        ) : (
          <PaymentProofForm
            userId={userId}
            pharmacyId={ws.id}
            plans={plans.data}
            currentPlanSlug={ws.plan_slug}
            onSubmitted={() => {
              for (const queryKey of [
                ["workspaces", userId],
                ["owner-billing", ws.id],
                ["my-business", userId],
              ])
                void qc.invalidateQueries({ queryKey });
              onClose();
            }}
          />
        )}
      </div>
    </Modal>
  );
}
