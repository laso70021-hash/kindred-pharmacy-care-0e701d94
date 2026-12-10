import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { useAuth } from "@/hooks/useAuth";
import { hasPermission } from "@/lib/access";
import { SupplierOperationsService } from "@/lib/supplier-operations-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { ORDER_STATUS_LABEL } from "@/lib/supplier-portal";
import { SectionHeader, cardCls, ghostBtn, primaryBtn, inputCls, errorText, Modal } from "./ws-ui";
export function SupplierOperationsTab({
  ws,
  initialDispatchOrder,
  orderId,
  orderNumber,
}: {
  ws: Workspace;
  initialDispatchOrder?: string;
  orderId?: string;
  orderNumber?: string;
}) {
  const { user } = useAuth(),
    scope = useInventoryScope(ws, false, false);
  const organization = [
    "orders.support",
    "orders.process",
    "warehouse.fulfill",
    "dispatch.manage",
    "quality.manage",
  ].some((p) => hasPermission(ws, p, null));
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(0),
    [open, setOpen] = useState(orderId ?? "");
  const branch = scope.branch;
  useEffect(() => {
    setPage(0);
    setOpen(orderId ?? "");
  }, [branch, orderId]);
  const qc = useQueryClient(),
    pending = useRef(false);
  const [view, setView] = useState<"orders" | "quality">("orders"),
    [busy, setBusy] = useState(false),
    [actionError, setActionError] = useState("");
  const [review, setReview] = useState<{
      kind: "allocation" | "batch";
      id: string;
      name: string;
      action: string;
    } | null>(null),
    [reviewNote, setReviewNote] = useState("");
  const [shipment, setShipment] = useState<string | null>(initialDispatchOrder ?? null),
    [pickup, setPickup] = useState(""),
    [driver, setDriver] = useState(""),
    [dispatchNote, setDispatchNote] = useState("");
  const [packageCount, setPackageCount] = useState(1),
    [handling, setHandling] = useState("");
  const [carrierType, setCarrierType] = useState<"staff" | "external_driver" | "transport_company">(
    "staff",
  );
  const [carrierName, setCarrierName] = useState(""),
    [carrierPhone, setCarrierPhone] = useState("");
  const riders = useQuery({
    queryKey: ["supplier-riders", ws.id, user?.id, ws.access?.revision, pickup],
    queryFn: () => SupplierOperationsService.riders(ws.id, pickup),
    enabled: !!shipment && !!pickup && carrierType === "staff",
    retry: false,
  });
  const canQuality = hasPermission(ws, "quality.manage", branch || null);
  const quality = useQuery({
    queryKey: ["supplier-quality", ws.id, user?.id, ws.access?.revision, branch, search, page],
    queryFn: () =>
      SupplierOperationsService.qualityBatches(ws.id, branch || null, search, page * 50),
    enabled: view === "quality" && scope.ready && canQuality,
    refetchInterval: 15000,
    retry: false,
  });
  const run = async (action: () => Promise<unknown>, message: string) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setActionError("");
    try {
      await action();
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["supplier-operations", ws.id] }),
        qc.invalidateQueries({ queryKey: ["supplier-quality", ws.id] }),
        qc.invalidateQueries({ queryKey: ["ws", ws.id] }),
      ]);
      setReview(null);
      setReviewNote("");
      toast.success(message);
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const rows = useQuery({
    queryKey: [
      "supplier-operations",
      ws.id,
      user?.id,
      ws.access?.revision,
      branch,
      search,
      page,
      orderId,
      orderNumber,
    ],
    queryFn: async () => {
      const orders = await SupplierOperationsService.orders(
        ws.id,
        branch || null,
        orderNumber ?? search,
        orderId ? 0 : page * 50,
      );
      return orderId ? orders.filter((order) => order.id === orderId) : orders;
    },
    enabled: view === "orders" && scope.ready && (organization || !!branch),
    refetchInterval: 15_000,
    retry: false,
  });
  return (
    <section className="space-y-4">
      <SectionHeader
        title="Supplier operations"
        subtitle="Customer order progress and allocated products. Commercial amounts and payment information are restricted to their authorized modules."
      />
      <div className="flex flex-wrap gap-2">
        <button
          className={view === "orders" ? primaryBtn : ghostBtn}
          onClick={() => {
            setView("orders");
            setPage(0);
          }}
        >
          Orders & fulfillment
        </button>
        {canQuality && !orderId && (
          <button
            className={view === "quality" ? primaryBtn : ghostBtn}
            onClick={() => {
              setView("quality");
              setPage(0);
            }}
          >
            Batch quality & recalls
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        {!orderId && (
          <label className="text-sm flex-1">
            Search order or customer
            <input
              className={inputCls}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </label>
        )}
      </div>
      {branch && (
        <p className="text-xs text-slate-500">
          Warehouse results include orders with recorded stock allocations from this warehouse.
          Orders awaiting allocation require organization-wide operational access.
        </p>
      )}
      {(actionError ||
        (view === "orders" && rows.error) ||
        scope.error ||
        (view === "quality" && quality.error)) && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {actionError || errorText(rows.error || scope.error || quality.error)}
        </p>
      )}
      {view === "quality" && canQuality && (
        <div className="space-y-3">
          {quality.isPending ? (
            <p role="status">Loading batch quality…</p>
          ) : quality.isSuccess && !quality.data.length ? (
            <p>No matching batches in this scope.</p>
          ) : null}
          {(quality.error ? [] : (quality.data ?? [])).map((b) => (
            <article key={b.id} className={`${cardCls} p-4 space-y-2`}>
              <h2 className="font-bold">
                {b.product_name} · {b.batch_number}
              </h2>
              <p className="text-sm">
                {b.branch_name} · Expiry {b.expiry_date} · {b.quantity} units on hand ·{" "}
                {b.quality_status}
              </p>
              {b.quality_reason && (
                <p className="text-sm text-slate-600">Review: {b.quality_reason}</p>
              )}
              {hasPermission(ws, "quality.manage", b.branch_id, true) && (
                <div className="flex flex-wrap gap-2">
                  {[
                    ["quarantined", "Quarantine"],
                    ["recalled", "Record recall"],
                    ["damaged", "Report damaged"],
                    ["released", "Review release"],
                  ].map(([status, label]) => (
                    <button
                      key={status}
                      className={ghostBtn}
                      disabled={busy || b.quality_status === status}
                      onClick={() => {
                        setReview({
                          kind: "batch",
                          id: b.id,
                          name: `${b.product_name} · ${b.batch_number}`,
                          action: status!,
                        });
                        setReviewNote("");
                        setActionError("");
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {view === "orders" &&
        (rows.isPending ? (
          <p role="status">Loading assigned operations…</p>
        ) : rows.isSuccess && !rows.data.length ? (
          <p>No matching orders in this authorized scope.</p>
        ) : null)}
      {view === "orders" &&
        (rows.error ? [] : (rows.data ?? [])).map((o) => (
          <article className={`${cardCls} p-4 space-y-3`} key={o.id}>
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <h2 className="font-bold">
                  {o.order_number} · {o.buyer_name}
                </h2>
                <p className="text-xs text-slate-500">
                  {o.branch_name} · {ORDER_STATUS_LABEL[o.status] ?? o.status}
                </p>
              </div>
              <button className={ghostBtn} onClick={() => setOpen(open === o.id ? "" : o.id)}>
                {open === o.id ? "Close details" : "View products & quantities"}
              </button>
            </div>
            {open === o.id && (
              <div className="space-y-3">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr>
                        <th className="py-2">Product</th>
                        <th className="text-right">Ordered quantity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {o.items.map((i) => (
                        <tr className="border-t" key={i.id}>
                          <td className="py-2">{i.product_name}</td>
                          <td className="text-right">{i.quantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!!o.allocations.length && (
                  <div className="overflow-x-auto">
                    <h3 className="font-bold text-sm">Recorded batch allocations</h3>
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Batch</th>
                          <th>Expiry</th>
                          <th className="text-right">Quantity</th>
                          <th>Packing</th>
                          <th>Quality</th>
                          <th>Authorized checks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {o.allocations.map((a) => (
                          <tr className="border-t" key={a.id}>
                            <td className="py-2">{a.product_name}</td>
                            <td>{a.batch_number}</td>
                            <td>{a.expiry_date}</td>
                            <td className="text-right">{a.quantity}</td>
                            <td className="p-2">{a.warehouse_status ?? "Awaiting verification"}</td>
                            <td className="p-2">
                              {a.quality_status ?? "Awaiting verification"}
                              {a.quality_note && <p className="text-xs">{a.quality_note}</p>}
                            </td>
                            <td className="p-2">
                              <div className="flex flex-wrap gap-2">
                                {[
                                  "confirmed",
                                  "preparing",
                                  "dispatched",
                                  "in_transit",
                                  "delivered",
                                ].includes(o.status) &&
                                  a.source_batch_id && (
                                    <>
                                      {a.can_fulfill && a.warehouse_status === "pending" && (
                                        <button
                                          disabled={busy}
                                          className={ghostBtn}
                                          onClick={() =>
                                            void run(
                                              () =>
                                                SupplierOperationsService.reviewAllocation(
                                                  a.id,
                                                  "pick",
                                                ),
                                              "Picking verified",
                                            )
                                          }
                                        >
                                          Verify picking
                                        </button>
                                      )}
                                      {a.can_fulfill && a.warehouse_status === "picked" && (
                                        <button
                                          disabled={busy}
                                          className={ghostBtn}
                                          onClick={() =>
                                            void run(
                                              () =>
                                                SupplierOperationsService.reviewAllocation(
                                                  a.id,
                                                  "pack",
                                                ),
                                              "Packing verified",
                                            )
                                          }
                                        >
                                          Confirm packing
                                        </button>
                                      )}
                                      {a.can_review_quality &&
                                        ["approve_quality", "block_quality"].map((action) => (
                                          <button
                                            disabled={
                                              busy ||
                                              (action === "approve_quality" &&
                                                !["packed", "legacy"].includes(
                                                  a.warehouse_status ?? "",
                                                ))
                                            }
                                            key={action}
                                            className={ghostBtn}
                                            onClick={() => {
                                              setReview({
                                                kind: "allocation",
                                                id: a.id,
                                                name: `${a.product_name} · ${a.batch_number}`,
                                                action,
                                              });
                                              setReviewNote("");
                                              setActionError("");
                                            }}
                                          >
                                            {action === "approve_quality"
                                              ? "Quality approval"
                                              : "Report quality issue"}
                                          </button>
                                        ))}
                                    </>
                                  )}
                                {!a.source_batch_id && (
                                  <span className="text-xs text-amber-700">
                                    Historical batch identity requires owner review.
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {o.delivery_address && <p className="text-sm">Destination: {o.delivery_address}</p>}
                {o.delivery_note && <p className="text-sm">Delivery note: {o.delivery_note}</p>}
                {["confirmed", "preparing", "dispatched"].includes(o.status) &&
                  scope.branches.some((b) => hasPermission(ws, "dispatch.manage", b.id, true)) && (
                    <button
                      className={primaryBtn}
                      disabled={busy}
                      onClick={() => {
                        setShipment(o.id);
                        setPickup(branch);
                        setDriver("");
                        setDispatchNote("");
                        setActionError("");
                      }}
                    >
                      Assign warehouse shipment
                    </button>
                  )}
              </div>
            )}
          </article>
        ))}
      <div className="flex gap-2">
        <button
          className={ghostBtn}
          disabled={!page || (view === "quality" ? quality.isFetching : rows.isFetching)}
          onClick={() => setPage((p) => p - 1)}
        >
          Previous
        </button>
        <button
          className={ghostBtn}
          disabled={
            (view === "quality" ? quality.isFetching : rows.isFetching) ||
            ((view === "quality" ? quality.data : rows.data)?.length ?? 0) < 50
          }
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </button>
      </div>
      {shipment && (
        <Modal
          title="Assign warehouse shipment"
          contained
          onClose={() => {
            if (!busy) setShipment(null);
          }}
        >
          <div className="p-4 min-h-0 overflow-y-auto space-y-3">
            <p className="text-sm">
              Packing and quality approval are verified before assignment. Each warehouse has one
              active delivery. Delivery confirmation does not add stock to the pharmacy.
            </p>
            <label className="block text-sm">
              Pickup warehouse
              <select
                className={inputCls}
                value={pickup}
                onChange={(e) => {
                  setPickup(e.target.value);
                  setDriver("");
                }}
              >
                <option value="">Select warehouse</option>
                {scope.branches
                  .filter((b) => hasPermission(ws, "dispatch.manage", b.id, true))
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block text-sm">
              Assigned driver
              <select
                className={inputCls}
                value={carrierType}
                onChange={(e) => setCarrierType(e.target.value as typeof carrierType)}
              >
                <option value="staff">Staff driver</option>
                <option value="external_driver">External driver name</option>
                <option value="transport_company">Transport company</option>
              </select>
            </label>
            {carrierType === "staff" ? (
              <label className="block text-sm">
                Staff driver
                <select
                  className={inputCls}
                  value={driver}
                  onChange={(e) => setDriver(e.target.value)}
                >
                  <option value="">
                    {riders.isFetching ? "Loading drivers…" : "Select active driver"}
                  </option>
                  {(riders.data ?? []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <label className="block text-sm">
                  {carrierType === "transport_company" ? "Transport company name" : "Driver name"}
                  <input
                    className={inputCls}
                    value={carrierName}
                    maxLength={200}
                    onChange={(e) => setCarrierName(e.target.value)}
                  />
                </label>
                <label className="block text-sm">
                  Contact phone (optional)
                  <input
                    type="tel"
                    className={inputCls}
                    value={carrierPhone}
                    maxLength={80}
                    onChange={(e) => setCarrierPhone(e.target.value)}
                  />
                </label>
              </>
            )}
            {carrierType === "staff" && pickup && riders.isSuccess && !riders.data.length && (
              <p>
                No active drivers are assigned to this warehouse. Ask the owner to review employee
                assignments.
              </p>
            )}
            <label className="block text-sm">
              Package count
              <input
                className={inputCls}
                type="number"
                min={1}
                max={100}
                step={1}
                value={packageCount}
                onChange={(e) => setPackageCount(Number(e.target.value))}
              />
            </label>
            <label className="block text-sm">
              Handling instructions
              <textarea
                className={inputCls}
                value={handling}
                maxLength={1000}
                onChange={(e) => setHandling(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              Handover notes
              <textarea
                className={inputCls}
                value={dispatchNote}
                maxLength={2000}
                onChange={(e) => setDispatchNote(e.target.value)}
              />
            </label>
            {(actionError || (carrierType === "staff" && riders.error)) && (
              <p role="alert" className="text-red-700">
                {actionError || errorText(riders.error)}
              </p>
            )}
          </div>
          <footer className="shrink-0 border-t p-4">
            <button
              className={primaryBtn}
              disabled={
                busy ||
                (carrierType === "staff" ? !driver : carrierName.trim().length < 2) ||
                !pickup ||
                !Number.isInteger(packageCount) ||
                packageCount < 1 ||
                packageCount > 100 ||
                (carrierType === "staff" && (riders.isFetching || !!riders.error))
              }
              onClick={() =>
                void run(async () => {
                  if (carrierType === "staff")
                    await SupplierOperationsService.dispatch(
                      shipment,
                      pickup,
                      driver,
                      dispatchNote,
                      packageCount,
                      handling,
                    );
                  else
                    await SupplierOperationsService.dispatchExternal(
                      shipment,
                      pickup,
                      carrierType,
                      carrierName.trim(),
                      carrierPhone.trim(),
                      dispatchNote,
                      packageCount,
                      handling,
                    );
                  setShipment(null);
                  setPackageCount(1);
                  setHandling("");
                  setCarrierName("");
                  setCarrierPhone("");
                  setCarrierType("staff");
                  await qc.invalidateQueries({ queryKey: ["deliveries", ws.id] });
                }, "Shipment assigned and package documents generated")
              }
            >
              Confirm shipment assignment
            </button>
          </footer>
        </Modal>
      )}
      {review && (
        <Modal
          title={`Quality review · ${review.name}`}
          contained
          onClose={() => {
            if (!busy) setReview(null);
          }}
        >
          <div className="min-h-0 overflow-y-auto p-4 space-y-3">
            <p className="text-sm">
              Record your findings for {review.action.replace(/_/g, " ")}. Quantities remain
              protected. Releasing a batch does not automatically approve an order.
            </p>
            <label className="block text-sm">
              Review reason
              <textarea
                className={inputCls}
                maxLength={2000}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
              />
            </label>
            {actionError && (
              <p role="alert" className="text-red-700 text-sm">
                {actionError}
              </p>
            )}
          </div>
          <footer className="shrink-0 border-t p-4">
            <button
              className={primaryBtn}
              disabled={busy || !reviewNote.trim()}
              onClick={() =>
                void run(
                  () =>
                    review.kind === "batch"
                      ? SupplierOperationsService.reviewBatch(review.id, review.action, reviewNote)
                      : SupplierOperationsService.reviewAllocation(
                          review.id,
                          review.action as "approve_quality" | "block_quality",
                          reviewNote,
                        ),
                  "Quality review recorded",
                )
              }
            >
              Confirm review
            </button>
          </footer>
        </Modal>
      )}
    </section>
  );
}
