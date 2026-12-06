import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Plus, Trash2 } from "lucide-react";
import { ProcurementService, WholesaleService, type CatalogItem } from "@/lib/pharmacy-service";
import type { Workspace, WsProduct } from "@/lib/pharmacy-types";
import {
  PROCUREMENT_STATUS,
  PROCUREMENT_APPROVALS_VERIFIED,
  type ProcurementDraftLine,
  type ProcurementPayload,
  type ProcurementRequest,
  type ProcurementSnapshot,
} from "@/lib/procurement";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { hasPermission } from "@/lib/access";
import { isReadOnly } from "@/lib/workspace";
import { matchCatalog } from "@/lib/supplier-match";
import { InventoryBranchSelect } from "./InventoryBranchSelect";
import { errorText } from "./ws-ui";
import { downloadPurchaseOrder } from "./purchase-order-pdf";
import "./business-dashboard.css";

const money = (n: number) => `TZS ${Math.round(n).toLocaleString("en-GB")}`;
type EditableLine = {
  key: string;
  productId: string | null;
  name: string;
  strength: string;
  stock: number;
  daily: number;
  quantity: number;
  supplierProductId: string;
  supplierId: string;
  unitCost: number;
};
const STEPS = [
  "Submit",
  "Approve",
  "Send to suppliers",
  "Supplier confirms",
  "Receive goods",
  "Invoice & close",
];

export function ProcurementTab({
  ws,
  userId,
  seed,
  onBack,
  onOrders,
}: {
  ws: Workspace;
  userId: string;
  seed: ProcurementDraftLine[] | null;
  onBack: () => void;
  onOrders: () => void;
}) {
  const scope = useInventoryScope(ws, true);
  const [selection, setSelection] = useState<ProcurementRequest | "new" | null>(
    seed ? "new" : null,
  );
  const snapshot = useQuery({
    queryKey: ["procurement", userId, ws.id, ws.role, ws.access?.revision, scope.branch],
    queryFn: () => ProcurementService.snapshot(ws.id, scope.branch || null),
    enabled: scope.ready && !!scope.branch,
    retry: false,
  });
  const catalogue = useQuery({
    queryKey: ["procurement-catalogue", userId, ws.id, ws.role, ws.access?.revision],
    queryFn: () => WholesaleService.catalog(),
    staleTime: 60_000,
  });
  const canWrite =
    hasPermission(ws, "procurement.manage", scope.branch || null, true) &&
    !isReadOnly(ws.status, ws.role);
  const bodyKey = `${ws.id}:${userId}:${scope.branch}:${ws.role}:${ws.access?.revision}:${typeof selection === "object" ? (selection?.id ?? "list") : selection}`;
  return (
    <div className="business-dashboard">
      <button className="bd-link self-start" onClick={onBack}>
        ‹ Back to {ws.business_type === "supplier" ? "Supplier" : "Pharmacy"} Dashboard
      </button>
      <div className="bd-heading">
        <div>
          <h1>{selection ? "Purchase order draft" : "Purchase requests"}</h1>
          <p className="bd-sub">
            {ws.name} · Independent approval before supplier orders · Stock changes only on receipt
          </p>
        </div>
        <div className="bd-controls">
          <label>
            Deliver to
            <InventoryBranchSelect
              branches={scope.branches}
              value={scope.branch}
              onChange={(id) => {
                scope.setBranch(id);
                setSelection(null);
              }}
              allowAll={false}
            />
          </label>
          {!selection && (
            <button
              className="bd-button bd-primary"
              disabled={!canWrite}
              onClick={() => setSelection("new")}
            >
              <Plus size={13} />
              New purchase request
            </button>
          )}
          <button className="bd-button" onClick={onOrders}>
            Supplier orders
          </button>
        </div>
      </div>
      {scope.error && (
        <p role="alert" className="bd-warning">
          {errorText(scope.error)}
        </p>
      )}
      {!PROCUREMENT_APPROVALS_VERIFIED && (
        <p role="alert" className="bd-warning">
          Purchase requests can be prepared here. Saving, submitting and approving are temporarily
          disabled while the new approval service is corrected and verified. Existing supplier
          orders continue through their current workflow.
        </p>
      )}
      {snapshot.isError && (
        <p role="alert" className="bd-warning">
          Purchase approvals are unavailable: {errorText(snapshot.error)}
          <button className="bd-link ml-3" onClick={() => void snapshot.refetch()}>
            Retry
          </button>
        </p>
      )}
      {!scope.branch && (
        <p className="bd-warning">
          Choose an active {ws.business_type === "supplier" ? "warehouse" : "branch"} to prepare a
          request.
        </p>
      )}
      {catalogue.isError && (
        <p role="alert" className="bd-warning">
          Supplier catalogue unavailable: {errorText(catalogue.error)}
        </p>
      )}
      {!selection ? (
        <section className="bd-card">
          <div className="bd-panel-head">
            <div>
              <h2>Requests & approvals</h2>
              <p className="bd-sub">
                Drafts, approval decisions and linked supplier quotes for the selected branch
              </p>
            </div>
          </div>
          {snapshot.isPending ? (
            <p className="bd-empty">Loading purchase requests…</p>
          ) : !snapshot.data?.requests.length ? (
            <p className="bd-empty">
              No purchase requests in this branch. Create a request or start from dashboard reorder
              priorities.
            </p>
          ) : (
            <div className="bd-table-scroll">
              <table className="bd-table">
                <thead>
                  <tr>
                    <th>Request</th>
                    <th>Status</th>
                    <th>Products</th>
                    <th>Total</th>
                    <th>Updated</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.data.requests.map((r) => (
                    <tr key={r.id}>
                      <td className="font-semibold">{r.number}</td>
                      <td>
                        <span className="bd-pill bd-pill-blue">{PROCUREMENT_STATUS[r.status]}</span>
                      </td>
                      <td>{r.items.length}</td>
                      <td>{money(r.total)}</td>
                      <td>
                        {new Intl.DateTimeFormat("en-GB", {
                          dateStyle: "medium",
                          timeZone: "Africa/Dar_es_Salaam",
                        }).format(new Date(r.updated_at))}
                      </td>
                      <td>
                        <button className="bd-link" onClick={() => setSelection(r)}>
                          Open request →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : !scope.isLoading && (selection !== "new" || catalogue.isSuccess) ? (
        <DraftEditor
          key={bodyKey}
          ws={ws}
          userId={userId}
          branch={scope.branch}
          branchName={scope.branches.find((b) => b.id === scope.branch)?.name ?? "Branch"}
          products={scope.products}
          catalogue={(catalogue.data ?? []).filter((c) => c.supplier_id !== ws.id)}
          initial={selection === "new" ? null : selection}
          seed={seed}
          snapshot={snapshot.data}
          canWrite={canWrite && snapshot.isSuccess}
          onList={() => setSelection(null)}
          onOrders={onOrders}
        />
      ) : (
        <p className="bd-empty">Loading branch inventory and supplier prices…</p>
      )}
    </div>
  );
}

function DraftEditor({
  ws,
  userId,
  branch,
  branchName,
  products,
  catalogue,
  initial,
  seed,
  snapshot,
  canWrite,
  onList,
  onOrders,
}: {
  ws: Workspace;
  userId: string;
  branch: string;
  branchName: string;
  products: WsProduct[];
  catalogue: CatalogItem[];
  initial: ProcurementRequest | null;
  seed: ProcurementDraftLine[] | null;
  snapshot: ProcurementSnapshot | undefined;
  canWrite: boolean;
  onList: () => void;
  onOrders: () => void;
}) {
  const qc = useQueryClient();
  const fromProduct = (p: WsProduct, quantity: number, daily = 0): EditableLine => ({
    key: p.id,
    productId: p.id,
    name: p.name,
    strength: p.strength,
    stock: p.stock,
    daily,
    quantity,
    supplierProductId: "",
    supplierId: "",
    unitCost: 0,
  });
  const [lines, setLines] = useState<EditableLine[]>(() =>
    initial
      ? initial.items.map((i, index) => ({
          key: `${i.supplier_product_id}-${index}`,
          productId: i.product_id,
          name: i.name,
          strength: i.strength ?? "",
          quantity: i.quantity,
          supplierProductId: i.supplier_product_id,
          supplierId: i.supplier_id,
          unitCost: i.unit_cost,
          stock: i.stock,
          daily: i.daily_rate,
        }))
      : (seed ?? []).flatMap((i) => {
          const p = products.find((p) => p.id === i.productId);
          return p ? [fromProduct(p, i.quantity, i.daily)] : [];
        }),
  );
  const [saved, setSaved] = useState(initial);
  const [delivery, setDelivery] = useState(initial?.expected_delivery ?? "");
  const [terms, setTerms] = useState(initial?.payment_terms ?? "Per supplier quotation");
  const [note, setNote] = useState(
    initial?.note ?? "Please provide batch numbers and expiry dates for review before delivery.",
  );
  const [reviewNote, setReviewNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedStep, setSelectedStep] = useState(
    initial?.status === "pending_approval" ? 1 : initial?.status === "approved" ? 2 : 0,
  );
  const [changed, setChanged] = useState(!initial);
  // One key survives a failed/uncertain request. A successful save starts a new operation.
  const requestKeys = useRef(new Map<string, string>());
  const requestKey = (operation: string) => {
    let key = requestKeys.current.get(operation);
    if (!key) {
      key = crypto.randomUUID();
      requestKeys.current.set(operation, key);
    }
    return key;
  };
  const editable = canWrite && (!saved || saved.status === "draft");
  const total = lines.reduce((n, l) => n + l.quantity * l.unitCost, 0);
  const supplierIds = [...new Set(lines.map((l) => l.supplierId).filter(Boolean))];
  const groupIds = [...supplierIds, ...(lines.some((l) => !l.supplierId) ? [""] : [])];
  const supplierName = (id: string) =>
    catalogue.find((c) => c.supplier_id === id)?.supplier_name ??
    (id ? "Supplier" : "Choose a supplier for these products");
  const independent = snapshot?.approvers.filter((a) => a.id !== userId) ?? [];
  const patch = (key: string, change: Partial<EditableLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...change } : l)));
    setChanged(true);
  };
  const payload = (): ProcurementPayload => ({
    expected_delivery: delivery || null,
    payment_terms: terms,
    note,
    items: lines.map((l) => ({
      product_id: l.productId,
      supplier_product_id: l.supplierProductId,
      supplier_id: l.supplierId,
      quantity: l.quantity,
    })),
  });
  const valid =
    PROCUREMENT_APPROVALS_VERIFIED &&
    !!branch &&
    lines.length > 0 &&
    lines.every(
      (l) =>
        l.supplierId &&
        l.supplierProductId &&
        Number.isSafeInteger(l.quantity) &&
        l.quantity > 0 &&
        l.quantity <= 999999,
    );
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["procurement"] });
    await qc.invalidateQueries({ queryKey: ["wholesale"] });
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
      await refresh();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!editable || !valid)
      throw new Error(
        "Choose an exact supplier catalogue product and a whole positive quantity for every line.",
      );
    const operation = `save:${JSON.stringify(payload())}:${saved?.revision ?? 0}`;
    const r = await ProcurementService.save(
      ws.id,
      branch,
      payload(),
      requestKey(operation),
      saved ?? undefined,
    );
    requestKeys.current.delete(operation);
    setSaved(r);
    setChanged(false);
    setLines(
      r.items.map((i, index) => ({
        key: `${i.supplier_product_id}-${index}`,
        productId: i.product_id,
        name: i.name,
        strength: i.strength ?? "",
        quantity: i.quantity,
        supplierProductId: i.supplier_product_id,
        supplierId: i.supplier_id,
        unitCost: i.unit_cost,
        stock: i.stock,
        daily: i.daily_rate,
      })),
    );
    return r;
  };
  const submit = () =>
    void run(async () => {
      if (!saved || changed) {
        const r = await save();
        toast.success(
          `Draft saved at verified catalogue prices: ${money(r.total)}. Review the saved values, then submit.`,
        );
        return;
      }
      const r = await ProcurementService.submit(
        saved.id,
        saved.revision,
        requestKey(`submit:${saved.id}:${saved.revision}`),
      );
      setSaved(r);
      setSelectedStep(1);
      toast.success("Submitted for independent approval. No supplier order has been sent.");
    });
  const review = (decision: "approve" | "reject" | "changes") =>
    void run(async () => {
      if (!saved) return;
      if (decision !== "approve" && !reviewNote.trim())
        throw new Error("Enter a reason before rejecting or requesting changes.");
      const r = await ProcurementService.review(
        saved.id,
        saved.revision,
        requestKey(`review:${saved.id}:${saved.revision}:${decision}:${reviewNote}`),
        decision,
        reviewNote,
      );
      setSaved(r);
      setChanged(false);
      setSelectedStep(r.status === "approved" ? 2 : 0);
      toast.success(
        decision === "approve"
          ? "Request approved."
          : decision === "reject"
            ? "Request rejected."
            : "Returned to draft with your note.",
      );
    });
  return (
    <>
      <div className="bd-heading">
        <div>
          <h2 className="text-lg font-bold">
            {saved?.number ?? "New purchase order request"}{" "}
            <span className={`bd-pill ${saved?.status === "approved" ? "" : "bd-pill-amber"}`}>
              {saved ? PROCUREMENT_STATUS[saved.status] : "Draft · not saved"}
            </span>
          </h2>
          <p className="bd-sub">
            {ws.name} · {branchName} ·{" "}
            {saved ? `Revision ${saved.revision}` : "Generated from reorder priorities"}
            {changed ? " · Unsaved changes" : ""}
          </p>
        </div>
        <div className="bd-controls">
          <button className="bd-button" disabled={busy} onClick={onList}>
            All requests
          </button>
          <button
            className="bd-button"
            disabled={!editable || !valid || busy}
            onClick={() =>
              void run(async () => {
                await save();
                toast.success("Draft saved.");
              })
            }
          >
            Save draft
          </button>
          <button
            className="bd-button"
            disabled={!saved || changed || busy}
            onClick={() => {
              if (saved)
                void downloadPurchaseOrder(saved, ws.name, branchName, supplierName).catch((e) =>
                  toast.error(errorText(e)),
                );
            }}
          >
            <Download size={12} />
            Download PDF
          </button>
          {(!saved || saved.status === "draft") && (
            <button
              className="bd-button bd-primary"
              disabled={!editable || !valid || busy}
              onClick={submit}
            >
              {busy ? "Saving…" : "Submit for approval"}
            </button>
          )}
        </div>
      </div>
      <p className="rounded-lg bg-[#eaf0ff] p-3 text-xs text-[#1e40af]">
        Quantities cover <b>10 days of observed demand plus minimum safety stock</b>. Confirm the
        exact medicine, strength, selling unit and supplier before saving. Catalogue prices are
        verified by the server; a saved draft must be reviewed before submission.
      </p>
      <div className="bd-kpis">
        {[
          { label: "Order total", value: money(total) },
          { label: "Line items", value: `${lines.length} products` },
          { label: "Suppliers", value: String(supplierIds.length) },
          { label: "Recovers lost sales", value: "Not measured" },
        ].map((k) => (
          <div className="bd-card bd-kpi" key={k.label}>
            <span className="bd-kpi-title">{k.label}</span>
            <strong className="bd-value">{k.value}</strong>
          </div>
        ))}
      </div>
      <div className="bd-draft-groups">
        {groupIds.map((id) => (
          <section key={id} className="bd-card">
            <div className="bd-panel-head">
              <div>
                <h2>{supplierName(id)}</h2>
                <p className="bd-sub">
                  {id
                    ? "Exact catalogue selection · unit prices verified on save"
                    : "No product substitutions are selected automatically"}
                </p>
              </div>
              <div className="text-right">
                <p className="bd-note">Subtotal</p>
                <b>
                  {money(
                    lines
                      .filter((l) => l.supplierId === id)
                      .reduce((n, l) => n + l.quantity * l.unitCost, 0),
                  )}
                </b>
              </div>
            </div>
            <div className="bd-table-scroll">
              <table className="bd-table">
                <thead>
                  <tr>
                    <th>Product / supplier match</th>
                    <th>Reason</th>
                    <th>On hand</th>
                    <th>Avg / day</th>
                    <th>Order qty</th>
                    <th>Unit cost</th>
                    <th>Line total</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {lines
                    .filter((l) => l.supplierId === id)
                    .map((l) => {
                      const matches = matchCatalog(
                        { name: l.name, strength: l.strength, quantity: l.quantity },
                        catalogue,
                      );
                      const options =
                        l.supplierProductId &&
                        !matches.some((c) => c.product_id === l.supplierProductId)
                          ? [
                              ...matches,
                              ...catalogue.filter((c) => c.product_id === l.supplierProductId),
                            ]
                          : matches;
                      return (
                        <tr key={l.key}>
                          <td>
                            <b>{l.name}</b>
                            <p className="bd-note">{l.strength}</p>
                            {editable && (
                              <select
                                className="mt-2 max-w-[250px] h-9 border rounded-md bg-white text-[10px]"
                                aria-label={`Supplier product for ${l.name}`}
                                value={l.supplierProductId}
                                onChange={(e) => {
                                  const c = catalogue.find((c) => c.product_id === e.target.value);
                                  patch(
                                    l.key,
                                    c
                                      ? {
                                          supplierProductId: c.product_id,
                                          supplierId: c.supplier_id,
                                          unitCost: c.unit_price,
                                        }
                                      : { supplierProductId: "", supplierId: "", unitCost: 0 },
                                  );
                                }}
                              >
                                <option value="">Choose exact supplier product…</option>
                                {options.map((c) => (
                                  <option key={c.product_id} value={c.product_id}>
                                    {c.supplier_name} · {c.name} {c.strength} ·{" "}
                                    {money(c.unit_price)} · {c.stock} available
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td>
                            <span
                              className={`bd-pill ${l.stock <= 0 ? "bd-pill-red" : "bd-pill-amber"}`}
                            >
                              {l.stock <= 0
                                ? "Out of stock"
                                : l.daily > 0
                                  ? `Low · ${Math.floor(l.stock / l.daily)} days`
                                  : "Minimum stock"}
                            </span>
                          </td>
                          <td>{l.stock}</td>
                          <td>{l.daily.toFixed(1)}</td>
                          <td>
                            <input
                              aria-label={`Order quantity for ${l.name}`}
                              className="h-9 w-20 rounded-md border border-slate-200 bg-white text-center font-bold"
                              type="number"
                              min={1}
                              max={999999}
                              step={1}
                              disabled={!editable || busy}
                              value={l.quantity || ""}
                              onChange={(e) => patch(l.key, { quantity: Number(e.target.value) })}
                            />
                          </td>
                          <td>{l.supplierProductId ? l.unitCost.toLocaleString("en-GB") : "—"}</td>
                          <td className="font-bold">
                            {l.supplierProductId
                              ? (l.quantity * l.unitCost).toLocaleString("en-GB")
                              : "—"}
                          </td>
                          <td>
                            {editable && (
                              <button
                                aria-label={`Remove ${l.name}`}
                                className="text-slate-400"
                                onClick={() => {
                                  setLines((prev) => prev.filter((x) => x.key !== l.key));
                                  setChanged(true);
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
      {editable && (
        <label className="bd-field max-w-md">
          Add a product
          <select
            aria-label="Add product to purchase request"
            value=""
            onChange={(e) => {
              const p = products.find((p) => p.id === e.target.value);
              if (p) {
                setLines((prev) => [
                  ...prev,
                  fromProduct(p, Math.max(1, p.min_stock_level * 2 - p.stock)),
                ]);
                setChanged(true);
              }
            }}
          >
            <option value="">Choose product…</option>
            {products
              .filter((p) => !lines.some((l) => l.productId === p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.strength}
                </option>
              ))}
          </select>
        </label>
      )}
      {!lines.length && (
        <p className="bd-empty bd-card">
          No products yet. Add a product from this branch’s inventory.
        </p>
      )}
      <div className="bd-draft-bottom">
        <section className="bd-card bd-draft-fields">
          <label className="bd-field">
            Deliver to
            <input value={`${ws.name} · ${branchName}`} readOnly />
          </label>
          <label className="bd-field">
            Expected delivery
            <input
              aria-label="Expected delivery"
              type="date"
              value={delivery}
              disabled={!editable}
              onChange={(e) => {
                setDelivery(e.target.value);
                setChanged(true);
              }}
            />
          </label>
          <label className="bd-field">
            Payment terms
            <select
              aria-label="Payment terms"
              value={terms}
              disabled={!editable}
              onChange={(e) => {
                setTerms(e.target.value);
                setChanged(true);
              }}
            >
              {[
                "Per supplier quotation",
                "Payment before dispatch",
                "Credit · 30 days",
                "Credit · 14 days",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <div className="bd-field col-span-full">
            Approver
            <p className="text-xs text-slate-700">
              {independent.length
                ? independent.map((a) => a.name).join(" · ")
                : "An independent authorized owner or manager must review this request."}
            </p>
            <p className="bd-note">
              The requester cannot approve their own request. Manager limits are enforced by the
              platform.
            </p>
          </div>
          <label className="bd-field col-span-full">
            Note to supplier
            <textarea
              aria-label="Note to supplier"
              maxLength={2000}
              value={note}
              disabled={!editable}
              onChange={(e) => {
                setNote(e.target.value);
                setChanged(true);
              }}
            />
          </label>
        </section>
        <section className="bd-card bd-draft-summary">
          <h2 className="font-bold text-sm">Order summary</h2>
          {supplierIds.map((id) => (
            <div key={id} className="flex justify-between gap-3 text-xs">
              <span>{supplierName(id)}</span>
              <span>
                {money(
                  lines
                    .filter((l) => l.supplierId === id)
                    .reduce((n, l) => n + l.quantity * l.unitCost, 0),
                )}
              </span>
            </div>
          ))}
          <div className="flex justify-between text-xs">
            <span>Tax</span>
            <span>Per supplier invoice</span>
          </div>
          <div className="border-t pt-3 flex justify-between font-bold">
            <span>Total</span>
            <span>{money(total)}</span>
          </div>
          {editable && (
            <button className="bd-button bd-primary" disabled={!valid || busy} onClick={submit}>
              Submit for approval
            </button>
          )}
          <p className="bd-note">
            Approval enables a separate quote request to each supplier. No payment, email, SMS or
            stock movement occurs when saving or approving a draft.
          </p>
        </section>
      </div>
      {saved && (
        <>
          <div className="bd-steps">
            {STEPS.map((label, i) => (
              <button
                className="bd-step"
                key={label}
                aria-current={selectedStep === i ? "step" : undefined}
                onClick={() => setSelectedStep(i)}
              >
                <span className="text-[9px] font-bold">STEP {i + 1}</span>
                <b>{label}</b>
              </button>
            ))}
          </div>
          <section className="bd-card p-5 space-y-3">
            <h2 className="font-bold text-base">{STEPS[selectedStep]}</h2>
            {selectedStep === 0 && (
              <p className="text-xs text-slate-600">
                {saved.status === "draft"
                  ? "Review this saved draft, then submit it for an independent decision."
                  : `Current request status: ${PROCUREMENT_STATUS[saved.status]}.`}
              </p>
            )}
            {selectedStep === 1 && (
              <>
                <p className="text-xs text-slate-600">
                  {saved.status === "pending_approval"
                    ? "The request is locked while an authorized independent approver reviews it."
                    : `Current status: ${PROCUREMENT_STATUS[saved.status]}`}
                </p>
                {saved.status === "pending_approval" && saved.created_by === userId && (
                  <p className="bd-warning">
                    You submitted this request. Another authorized approver must review it.
                  </p>
                )}
                {saved.status === "pending_approval" &&
                  saved.created_by !== userId &&
                  snapshot?.can_approve &&
                  canWrite && (
                    <>
                      <label className="bd-field">
                        Decision note
                        <textarea
                          aria-label="Approval decision note"
                          value={reviewNote}
                          maxLength={2000}
                          onChange={(e) => setReviewNote(e.target.value)}
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button
                          className="bd-button !text-red-700"
                          disabled={busy}
                          onClick={() => review("reject")}
                        >
                          Reject
                        </button>
                        <button
                          className="bd-button"
                          disabled={busy}
                          onClick={() => review("changes")}
                        >
                          Request changes
                        </button>
                        <button
                          className="bd-button bd-primary"
                          disabled={busy}
                          onClick={() => review("approve")}
                        >
                          Approve
                        </button>
                      </div>
                    </>
                  )}
              </>
            )}
            {selectedStep === 2 && (
              <>
                <p className="text-xs text-slate-600">
                  Approved requests are split by supplier. Send each quote request explicitly;
                  repeated clicks cannot create a second order for the same supplier.
                </p>
                {saved.status !== "approved" ? (
                  <p className="bd-warning">
                    Independent approval is required before supplier requests can be sent.
                  </p>
                ) : (
                  supplierIds.map((id) => (
                    <div
                      key={id}
                      className="flex flex-wrap items-center justify-between gap-3 border-b pb-3"
                    >
                      <b className="text-xs">{supplierName(id)}</b>
                      {saved.orders.some((o) => o.supplier_id === id) ? (
                        <button className="bd-link" onClick={onOrders}>
                          Quote requested · open orders →
                        </button>
                      ) : (
                        <button
                          className="bd-button bd-primary"
                          disabled={!canWrite || busy}
                          onClick={() =>
                            void run(async () => {
                              await ProcurementService.send(
                                saved.id,
                                id,
                                requestKey(`send:${saved.id}:${id}`),
                              );
                              const fresh = await ProcurementService.snapshot(ws.id, branch);
                              const updated = fresh.requests.find((r) => r.id === saved.id);
                              if (updated) setSaved(updated);
                              toast.success(
                                "Supplier quote requested. Continue in supplier orders.",
                              );
                            })
                          }
                        >
                          Request supplier quote
                        </button>
                      )}
                    </div>
                  ))
                )}
              </>
            )}
            {selectedStep === 3 && (
              <>
                <p className="text-xs text-slate-600">
                  The supplier reviews the linked quote in their own order portal. Prices and
                  availability are confirmed there before payment and dispatch.
                </p>
                <button className="bd-button bd-primary" onClick={onOrders}>
                  Open supplier order portal
                </button>
              </>
            )}
            {selectedStep === 4 && (
              <>
                <p className="text-xs text-slate-600">
                  Review every delivered product through the existing order receiving workflow.
                  Missing, damaged, wrong or expired items must be reported before stock is added.
                </p>
                <p className="bd-warning">
                  Partial deliveries are not supported by the current receiving contract. Report a
                  discrepancy rather than confirming an incomplete delivery.
                </p>
                <button className="bd-button bd-primary" onClick={onOrders}>
                  Review delivered orders
                </button>
              </>
            )}
            {selectedStep === 5 && (
              <>
                <p className="text-xs text-slate-600">
                  Supplier invoices and receipts remain available in the existing order documents.
                </p>
                <p className="bd-warning">
                  Automatic PO / goods receipt / invoice matching is not yet supported. Opening a
                  document does not approve payment or close the request.
                </p>
                <button className="bd-button" onClick={onOrders}>
                  Open invoices & order documents
                </button>
              </>
            )}
          </section>
          <section className="bd-card p-5">
            <h2 className="font-bold text-sm mb-3">Audit trail</h2>
            <div className="space-y-3">
              {[...saved.events].reverse().map((e, i) => (
                <div key={`${e.at}-${i}`} className="flex items-start gap-3 text-xs">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-700" />
                  <div>
                    <b>
                      {new Intl.DateTimeFormat("en-GB", {
                        timeZone: "Africa/Dar_es_Salaam",
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(e.at))}
                    </b>{" "}
                    · {e.actor} · {e.action.replaceAll("_", " ")}
                    {e.note && <p className="bd-note">{e.note}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}
