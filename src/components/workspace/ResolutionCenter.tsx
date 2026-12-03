import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { Workspace } from "@/lib/pharmacy-types";
import { WholesaleService } from "@/lib/pharmacy-service";
import { Modal, Empty, SectionHeader, ghostBtn, errorText } from "./ws-ui";
import { OrderResolutionPanel } from "./OrderResolutionPanel";
export function ResolutionCenter({ ws }: { ws: Workspace }) {
  const { user } = useAuth();
  const [selected, setSelected] = useState<{
    id: string;
    side: "buyer" | "supplier";
    branchId: string;
  } | null>(null);
  const cases = useQuery({
    queryKey: ["resolution-cases", user?.id, ws.id, ws.active_branch_id, ws.access?.revision],
    queryFn: () => WholesaleService.resolutionCases(ws.id, ws.active_branch_id ?? null),
    refetchInterval: 15000,
  });
  const manifest = useQuery({
    queryKey: ["case-manifest", user?.id, ws.id, selected?.id, ws.access?.revision],
    queryFn: () =>
      WholesaleService.receivedOrderLedger(
        ws.id,
        selected!.side,
        selected!.side === "buyer" ? selected!.branchId : null,
      ),
    enabled: !!selected,
  });
  const order = manifest.data?.find((o) => o.id === selected?.id);
  return (
    <div className="space-y-4">
      <SectionHeader
        title="Resolution Center"
        subtitle="Review product problems, exchange documented proposals and escalate unresolved delivery cases. Inventory remains on hold until the case is resolved and the receiver completes final product confirmation."
      />
      {cases.error ? (
        <p role="alert">{errorText(cases.error)}</p>
      ) : cases.isPending ? (
        <Empty>Loading delivery cases...</Empty>
      ) : !cases.data?.length ? (
        <Empty>No delivery cases in your authorized scope.</Empty>
      ) : (
        <div className="space-y-3">
          {cases.data.map((c) => (
            <article
              key={c.id}
              className="rounded-xl border bg-white p-4 flex flex-wrap justify-between gap-3"
            >
              <div>
                <h3 className="font-semibold">
                  {c.number} - {c.state}
                </h3>
                <p className="text-sm text-slate-600">{c.note}</p>
              </div>
              <button className={ghostBtn} onClick={() => setSelected(c)}>
                View delivery case
              </button>
            </article>
          ))}
        </div>
      )}
      {selected && (
        <Modal
          title={`Delivery case ${order?.number ?? ""}`}
          contained
          onClose={() => setSelected(null)}
        >
          <div className="min-h-0 overflow-auto p-4">
            {order ? (
              <OrderResolutionPanel order={order} ws={ws} side={selected.side} />
            ) : (
              <p role={manifest.error ? "alert" : undefined}>
                {manifest.error ? errorText(manifest.error) : "Loading order details..."}
              </p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
