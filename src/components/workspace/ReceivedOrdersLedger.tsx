import { OrderFulfillmentActions } from "./OrderFulfillmentActions";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { hasPermission } from "@/lib/access";
import type { Workspace } from "@/lib/pharmacy-types";
import { WholesaleService } from "@/lib/pharmacy-service";
import { ORDER_STATUS_LABEL } from "@/lib/supplier-portal";
import { formatDateDeterministic, formatNumber } from "@/lib/utils";
import { Empty, Modal, SectionHeader, cardCls, ghostBtn, errorText } from "./ws-ui";

/** Incoming order requests, not prescription records or an inventory receipt action. */
export function ReceivedOrdersLedger({
  ws,
  incoming = false,
  branchId,
}: {
  ws: Workspace;
  incoming?: boolean;
  branchId?: string | null;
}) {
  const { user } = useAuth();
  const [selected, setSelected] = useState<string | null>(null);
  const side = !incoming && ws.business_type === "supplier" ? "supplier" : "buyer";
  const branch = side === "supplier" ? null : (branchId !== undefined ? branchId : ws.active_branch_id ?? null);
  const allowed =
    hasPermission(ws, "procurement.view", branch) ||
    (side === "buyer" && hasPermission(ws, "inventory.view", branch));
  const query = useQuery({
    queryKey: [
      "received-order-ledger",
      user?.id,
      ws.id,
      side,
      branch,
      ws.role,
      ws.access?.revision,
      ws.assigned_branch_ids,
    ],
    queryFn: () => WholesaleService.receivedOrderLedger(ws.id, side, branch),
    enabled: !!user && allowed,
    refetchInterval: 30000,
  });
  const rows = (query.data ?? []).filter(
      (row) => !incoming || !["rejected", "cancelled"].includes(row.status),
    ),
    order = rows.find((row) => row.id === selected);
  return (
    <div className="space-y-4">
      <SectionHeader
        title={incoming ? "Incoming supplier orders" : "Received orders"}
        subtitle={
          incoming
            ? "Track incoming stock and confirm the protected delivery manifest. Unreceived orders are excluded from sellable stock."
            : side === "supplier"
              ? "Orders requested from this business. Open an order to view its product names and requested quantities."
              : "Your supplier orders for receiving. Open each order to view its products and quantities."
        }
      />
      {!allowed ? (
        <Empty>Your role does not have permission to view orders in this scope.</Empty>
      ) : query.error ? (
        <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">
          {errorText(query.error)}
        </p>
      ) : query.isPending ? (
        <Empty>Loading received orders…</Empty>
      ) : !rows.length ? (
        <Empty>No received orders in this scope.</Empty>
      ) : (
        <div className={`${cardCls} overflow-x-auto`}>
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="p-3">Order</th>
                <th>Date</th>
                <th>Status</th>
                <th>Business / receiving branch</th>
                <th>Products</th>
                <th>Requested quantity</th>
                <th className="p-3">Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="p-3 font-semibold">{row.number}</td>
                  <td>{formatDateDeterministic(row.createdAt)}</td>
                  <td>{ORDER_STATUS_LABEL[row.status] ?? row.status}</td>
                  <td>
                    {row.partnerName ?? "�"}
                    <div className="text-xs text-slate-500">{row.branchName}</div>
                  </td>
                  <td>{row.items.length}</td>
                  <td>{formatNumber(row.items.reduce((sum, item) => sum + item.quantity, 0))}</td>
                  <td className="p-3">
                    <button
                      className={ghostBtn}
                      onClick={() => setSelected(row.id)}
                      aria-label={`View order ${row.number}`}
                    >
                      <FileText className="size-4" />
                      View order
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {order && (
        <Modal title={`Order ${order.number}`} contained onClose={() => setSelected(null)}>
          <div className="min-h-0 overflow-auto p-4 space-y-3">
            <p className="text-sm text-slate-500">
              {ORDER_STATUS_LABEL[order.status] ?? order.status} ·{" "}
              {formatDateDeterministic(order.createdAt)}
            </p>
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50">
                <tr>
                  <th className="p-3">Product name</th>
                  <th className="p-3 text-right">Requested quantity</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.id} className="border-t">
                    <td className="p-3">
                      {item.name}
                      {item.batches?.map((batch, i) => (
                        <div key={i} className="text-xs text-slate-500">
                          Batch {batch.number} � Expiry {formatDateDeterministic(batch.expiry)} �{" "}
                          {formatNumber(batch.quantity)} units
                        </div>
                      ))}
                    </td>
                    <td className="p-3 text-right">{formatNumber(item.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-slate-500">
              Quantities are shown exactly as requested. Only an authorized receipt confirmation
              adds the dispatched quantities to inventory.
            </p>
            <OrderFulfillmentActions key={order.id} order={order} ws={ws} side={side} />
          </div>
        </Modal>
      )}
    </div>
  );
}
