import { useState } from "react";
import { HistoricalInventoryTab } from "./HistoricalInventoryTab";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil, Download, Check, X } from "lucide-react";
import { toast } from "sonner";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { hasPermission } from "@/lib/access";
import { EntryService, WorkspaceService, type StockCorrection } from "@/lib/pharmacy-service";
import type { WsBatch, Workspace } from "@/lib/pharmacy-types";
import type { EntryRow } from "@/lib/entry-model";
import { INVENTORY_WORKSPACE_PAGES, type InventoryWorkspacePage } from "@/lib/workspace-navigation";
import { formatNumber, formatDateDeterministic } from "@/lib/utils";
import { toCsv } from "@/lib/analytics";
import { InventoryTab } from "./InventoryTab";
import { TransfersTab } from "./TransfersTab";
import { EntryForm } from "./EntryForm";
import { InventoryBranchSelect } from "./InventoryBranchSelect";
import {
  cardCls,
  Empty,
  Field,
  Modal,
  SectionHeader,
  errorText,
  ghostBtn,
  inputCls,
  primaryBtn,
} from "./ws-ui";

export function InventoryWorkspaceTab({
  ws,
  userId,
  page,
}: {
  ws: Workspace;
  userId: string;
  page: InventoryWorkspacePage;
}) {
  if (page === "historical-valuation" || page === "price-history")
    return (
      <HistoricalInventoryTab
        key={`${ws.id}:${page}`}
        ws={ws}
        mode={page === "historical-valuation" ? "valuation" : "prices"}
      />
    );
  if (page === "current-stock" || page === "stock-details")
    return (
      <InventoryTab
        ws={ws}
        userId={userId}
        initialView={page === "current-stock" ? "table" : "batches"}
      />
    );
  if (page === "stock-requisitions" || page === "stock-issues")
    return (
      <TransfersTab
        ws={ws}
        userId={userId}
        initialStatus={page === "stock-requisitions" ? "pending" : "approved"}
        title={INVENTORY_WORKSPACE_PAGES[page].label}
      />
    );
  return (
    <InventoryReview
      key={`${ws.id}:${page}:${ws.active_branch_id ?? ""}`}
      ws={ws}
      userId={userId}
      page={page}
    />
  );
}

function InventoryReview({
  ws,
  userId,
  page,
}: {
  ws: Workspace;
  userId: string;
  page: InventoryWorkspacePage;
}) {
  const scope = useInventoryScope(ws),
    qc = useQueryClient();
  const { products, batches, branches, branch, setBranch, allowAll, key, isLoading, error } = scope;
  const [q, setQ] = useState(""),
    [editing, setEditing] = useState<EntryRow | null>(null);
  const [counting, setCounting] = useState<WsBatch | null>(null),
    [preview, setPreview] = useState<WsBatch | StockCorrection | null>(null);
  const [offset, setOffset] = useState(0);
  const buying = hasPermission(ws, "prices.buying", branch || null),
    selling = hasPermission(ws, "prices.selling", branch || null);
  const editable = !!branch && hasPermission(ws, "products.edit", branch, true),
    adjustable = hasPermission(ws, "inventory.adjust", branch || null, true);
  const canExport = hasPermission(ws, "products.export", branch || null);
  const adjustments = page === "stock-adjustments" || page === "stock-count";
  const corrections = useQuery({
    queryKey: key("corrections", `${branch}:${offset}`),
    queryFn: () => WorkspaceService.stockCorrections(ws.id, branch || null, offset),
    enabled: scope.ready && adjustments && ws.business_type === "supplier",
  });
  const entries = useQuery({
    queryKey: key("entry-products", branch),
    queryFn: () => EntryService.list(ws.id, "products", branch),
    enabled: editable && page === "price-list",
  });
  const refs = useQuery({
    queryKey: key("entry-refs", branch),
    queryFn: () => EntryService.references(ws.id, undefined, branch),
    enabled: !!editing,
  });
  const matching = products.filter((p) =>
    `${p.name} ${p.sku} ${p.barcode}`.toLowerCase().includes(q.toLowerCase()),
  );
  const ids = new Set(matching.map((p) => p.id)),
    shown = batches.filter((b) => ids.has(b.product_id));
  const refresh = () => void qc.invalidateQueries({ queryKey: ["ws", ws.id] });
  const exportRows = () => {
    const rows =
      page === "price-list"
        ? matching.map((p) => ({
            Product: p.name,
            SKU: p.sku,
            ...(buying ? { "Buy price": p.cost_price } : {}),
            ...(selling ? { "Sell price": p.selling_price } : {}),
            Quantity: p.stock,
          }))
        : shown.map((b) => ({
            Product: b.product_name,
            Batch: b.batch_number,
            Branch: branches.find((x) => x.id === b.branch_id)?.name ?? "",
            Quantity: b.quantity,
            Expiry: b.expiry_date,
            ...(buying
              ? { "Cost per unit": b.cost_per_unit, Value: b.quantity * b.cost_per_unit }
              : {}),
          }));
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${page}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="space-y-5">
      <SectionHeader
        title={INVENTORY_WORKSPACE_PAGES[page].label}
        subtitle={
          page === "stock-valuation"
            ? "Current batch quantities × recorded batch costs."
            : adjustments
              ? "Count each batch, preview the difference, then submit for the existing stock correction workflow."
              : "Current product prices. Changes use the existing product editor."
        }
        action={
          canExport && (
            <button className={ghostBtn} onClick={exportRows} disabled={!shown.length}>
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          )
        }
      />
      <div className="flex flex-wrap gap-3">
        <input
          aria-label="Search inventory"
          className={`${inputCls} sm:max-w-xs`}
          placeholder="Search name, SKU or barcode"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <InventoryBranchSelect
          branches={branches}
          value={branch}
          onChange={setBranch}
          allowAll={allowAll}
          className={`${inputCls} sm:max-w-xs`}
        />
      </div>
      {page === "stock-valuation" && buying && (
        <div className={`${cardCls} p-5`}>
          <p className="text-xs text-slate-500">
            Current recorded stock value · selected branch scope
          </p>
          <strong className="text-2xl font-black">
            TZS {formatNumber(shown.reduce((s, b) => s + b.quantity * b.cost_per_unit, 0))}
          </strong>
        </div>
      )}
      {error ? (
        <p role="alert">{errorText(error)}</p>
      ) : isLoading ? (
        <Empty>Loading inventory…</Empty>
      ) : (
        <div className={`${cardCls} overflow-auto`}>
          {page === "price-list" ? (
            <table className="w-full min-w-[650px] text-left text-xs">
              <thead>
                <tr className="border-b text-slate-500">
                  <th className="p-3">Product / SKU</th>
                  <th>Buy price</th>
                  <th>Sell price</th>
                  <th>Margin</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {matching.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100">
                    <td className="p-3 font-bold">
                      {p.name}
                      <small className="block font-normal">{p.sku}</small>
                    </td>
                    <td>{buying ? formatNumber(p.cost_price) : "Restricted"}</td>
                    <td>{selling ? formatNumber(p.selling_price) : "Restricted"}</td>
                    <td>
                      {buying && selling && p.selling_price > 0
                        ? `${(((p.selling_price - p.cost_price) / p.selling_price) * 100).toFixed(1)}%`
                        : "—"}
                    </td>
                    <td>
                      {editable && (
                        <button
                          className={ghostBtn}
                          disabled={
                            entries.isPending || !entries.data?.some((r) => r["id"] === p.id)
                          }
                          onClick={() =>
                            setEditing(entries.data?.find((r) => r["id"] === p.id) ?? null)
                          }
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b text-slate-500">
                  <th className="p-3">Product</th>
                  <th>Batch / branch</th>
                  <th>Quantity</th>
                  <th>Expiry</th>
                  {page === "stock-valuation" && <th>Batch cost / value</th>}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((b) => (
                  <tr key={b.id} className="border-b border-slate-100">
                    <td className="p-3 font-bold">{b.product_name}</td>
                    <td>
                      {b.batch_number}
                      <small className="block">
                        {branches.find((x) => x.id === b.branch_id)?.name}
                      </small>
                    </td>
                    <td>{formatNumber(b.quantity)}</td>
                    <td>{formatDateDeterministic(b.expiry_date)}</td>
                    {page === "stock-valuation" && (
                      <td>
                        {buying
                          ? `${formatNumber(b.cost_per_unit)} / ${formatNumber(b.quantity * b.cost_per_unit)}`
                          : "Restricted"}
                      </td>
                    )}
                    <td>
                      <div className="flex gap-2">
                        <button className={ghostBtn} onClick={() => setPreview(b)}>
                          <Eye className="h-3 w-3" />
                          Preview
                        </button>
                        {adjustments && adjustable && (
                          <button className={ghostBtn} onClick={() => setCounting(b)}>
                            <Pencil className="h-3 w-3" />
                            {page === "stock-count" ? "Count" : "Adjust"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!matching.length && <Empty>No products in this scope.</Empty>}
        </div>
      )}
      {adjustments && ws.business_type === "supplier" && (
        <section className={`${cardCls} p-4 space-y-3`}>
          <h3 className="font-bold">Count and adjustment history</h3>
          {corrections.error ? (
            <p role="alert">{errorText(corrections.error)}</p>
          ) : corrections.isPending ? (
            <Empty>Loading corrections…</Empty>
          ) : !corrections.data?.length ? (
            <Empty>No corrections on this page.</Empty>
          ) : (
            corrections.data.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-xs"
              >
                <div>
                  <strong>
                    {r.product_name} · {r.batch_number}
                  </strong>
                  <p>
                    {r.previous_quantity} → {r.counted_quantity} · {r.status} · {r.reason}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button className={ghostBtn} onClick={() => setPreview(r)}>
                    <Eye className="h-3 w-3" />
                    Preview
                  </button>
                  {r.status === "pending" && r.can_review && (
                    <CorrectionReview row={r} onSaved={refresh} />
                  )}
                </div>
              </div>
            ))
          )}
          <div className="flex gap-2">
            <button
              className={ghostBtn}
              disabled={!offset}
              onClick={() => setOffset((n) => Math.max(0, n - 50))}
            >
              Previous
            </button>
            <button
              className={ghostBtn}
              disabled={corrections.data?.length !== 50}
              onClick={() => setOffset((n) => n + 50)}
            >
              Next
            </button>
          </div>
        </section>
      )}
      {editing && (
        <EntryForm
          module="products"
          businessType={ws.business_type}
          initial={editing}
          existing={entries.data ?? []}
          references={refs.data ?? {}}
          onClose={() => setEditing(null)}
          onSave={async (row) => {
            await EntryService.save(ws.id, "products", { ...row, branch_id: branch }, editing["id"]);
            setEditing(null);
            refresh();
            toast.success("Product prices saved");
          }}
        />
      )}
      {counting && (
        <BatchCount
          ws={ws}
          userId={userId}
          batch={counting}
          onClose={() => setCounting(null)}
          onSaved={() => {
            setCounting(null);
            refresh();
          }}
        />
      )}
      {preview && (
        <Modal title="Stock preview" onClose={() => setPreview(null)} contained>
          <dl className="overflow-auto p-5 space-y-3 text-sm">
            {Object.entries(preview)
              .filter(
                ([k]) =>
                  ![
                    "id",
                    "can_review",
                    "batch_id",
                    "requested_by",
                    "reviewed_by",
                    "request_key",
                    "pharmacy_id",
                  ].includes(k),
              )
              .map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-slate-500">{k.replaceAll("_", " ")}</dt>
                  <dd>{String(v ?? "—")}</dd>
                </div>
              ))}
          </dl>
        </Modal>
      )}
    </div>
  );
}

function BatchCount({
  ws,
  userId,
  batch,
  onClose,
  onSaved,
}: {
  ws: Workspace;
  userId: string;
  batch: WsBatch;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [quantity, setQuantity] = useState(String(batch.quantity)),
    [reason, setReason] = useState(""),
    [review, setReview] = useState(false),
    [busy, setBusy] = useState(false);
  const [request] = useState(() => crypto.randomUUID());
  const value = Number(quantity),
    valid =
      quantity !== "" &&
      Number.isInteger(value) &&
      value >= 0 &&
      value !== batch.quantity &&
      reason.trim().length > 0;
  return (
    <Modal
      title={`${review ? "Preview" : "Enter"} batch count`}
      onClose={() => {
        if (!busy) onClose();
      }}
      contained
    >
      <form
        className="flex min-h-0 flex-col"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid || busy) return;
          if (!review) {
            setReview(true);
            return;
          }
          setBusy(true);
          try {
            await WorkspaceService.submitStockCount(ws.id, batch, value, reason.trim(), request);
            toast.success(
              ws.business_type === "supplier" ? "Count submitted for review" : "Batch count posted",
            );
            onSaved();
          } catch (e) {
            toast.error(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="overflow-auto p-5 space-y-4">
          <p className="text-sm font-bold">
            {batch.product_name} · {batch.batch_number}
          </p>
          <p className="text-xs">
            Recorded quantity: {batch.quantity}. Difference:{" "}
            {Number.isFinite(value) ? value - batch.quantity : "—"}.
          </p>
          <Field label="Physical quantity">
            <input
              type="number"
              min="0"
              step="1"
              required
              readOnly={review}
              className={inputCls}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </Field>
          <Field label="Reason">
            <textarea
              required
              maxLength={2000}
              readOnly={review}
              className={inputCls}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          {review && ws.business_type === "supplier" && (
            <p className="text-xs text-slate-500">
              This submits a count for approval. Stock changes only after an authorized review.
            </p>
          )}
        </div>
        <footer className="flex shrink-0 justify-end gap-2 border-t p-4">
          {review && (
            <button
              type="button"
              disabled={busy}
              className={ghostBtn}
              onClick={() => setReview(false)}
            >
              Edit
            </button>
          )}
          <button disabled={!valid || busy} className={primaryBtn}>
            {busy ? "Saving…" : review ? "Submit count" : "Preview count"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

function CorrectionReview({ row, onSaved }: { row: StockCorrection; onSaved: () => void }) {
  const [decision, setDecision] = useState<boolean | null>(null),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <button className={ghostBtn} onClick={() => setDecision(true)}>
        <Check className="h-3 w-3" />
        Approve
      </button>
      <button className={ghostBtn} onClick={() => setDecision(false)}>
        <X className="h-3 w-3" />
        Reject
      </button>
      {decision !== null && (
        <Modal
          title="Review stock correction"
          onClose={() => {
            if (!busy) setDecision(null);
          }}
          contained
        >
          <form
            className="flex min-h-0 flex-col"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await WorkspaceService.reviewStockCorrection(row.id, decision, note);
                setDecision(null);
                onSaved();
                toast.success("Correction reviewed");
              } catch (e) {
                toast.error(errorText(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="overflow-auto p-5 space-y-3">
              <p>
                {row.product_name}: {row.previous_quantity} → {row.counted_quantity}
              </p>
              <p>{row.reason}</p>
              <Field label="Review note">
                <textarea
                  className={inputCls}
                  required={!decision}
                  value={note}
                  maxLength={2000}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
            </div>
            <footer className="shrink-0 border-t p-4">
              <button className={primaryBtn} disabled={busy}>
                {busy ? "Saving…" : decision ? "Approve correction" : "Reject correction"}
              </button>
            </footer>
          </form>
        </Modal>
      )}
    </>
  );
}
