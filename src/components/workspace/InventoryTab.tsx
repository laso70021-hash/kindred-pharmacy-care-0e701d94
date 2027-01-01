import { ProductNewBadge } from "./ProductNewBadge";
import { useOffline } from "@/components/pwa/OfflineProvider";
import { useOnline } from "@/hooks/useOnline";
import { useProductSelection } from "@/hooks/useProductSelection";
import { ProductBulkActions } from "./ProductBulkActions";
import { DeleteProductsDialog } from "./DeleteProductsDialog";
import { ProductImage } from "@/components/common/ProductImage";
import { useEffect, useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, PackagePlus, Search, Upload } from "lucide-react";
import { EntryForm } from "./EntryForm";
import { ProductsCanvas } from "./ProductsCanvas";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { EntryService, WorkspaceService } from "@/lib/pharmacy-service";
import type { Workspace, WsProduct } from "@/lib/pharmacy-types";
import { can, stockState, EXPIRY_WARNING_DAYS } from "@/lib/workspace";
import { formatNumber, formatDateDeterministic } from "@/lib/utils";
import {
  cardCls,
  Empty,
  Field,
  Modal,
  errorText,
  ghostBtn,
  inputCls,
  primaryBtn,
  SectionHeader,
} from "./ws-ui";
import { hasPermission } from "@/lib/access";
import { productStockEdit } from "@/lib/product-stock-edit";

export function InventoryTab({
  ws,
  userId,
  onImport,
  initialView = "grid",
}: {
  ws: Workspace;
  userId: string;
  onImport?: (() => void) | undefined;
  initialView?: "table" | "grid" | "batches";
}) {
  const pid = ws.id;
  const offline = useOffline(),
    online = useOnline();
  const qc = useQueryClient();
  const editable = can(ws, "manageStock", ws.status);
  const buying = hasPermission(ws, "prices.buying");
  const selling = hasPermission(ws, "prices.selling");
  const { products, batches, branches, branch, setBranch, allowAll, isLoading, error, key } =
    useInventoryScope(ws);
  const canCreate = !!branch && hasPermission(ws, "products.create", branch, true);
  const canReceive = !!branch && hasPermission(ws, "inventory.receive", branch, true);
  const canAdjust = !!branch && hasPermission(ws, "inventory.adjust", branch, true);
  const canDelete = online && !!branch && hasPermission(ws, "products.delete", branch, true);
  const canRemoveUnusedStock =
    (ws.business_type !== "pharmacy" || !!branch) &&
    hasPermission(ws, "inventory.adjust", branch || null, true);
  const { data: entryProducts = [] } = useQuery({
    queryKey: key("entry-products", branch),
    queryFn: () => EntryService.list(pid, "products", branch),
    enabled: editable || canCreate || canReceive,
  });
  const { data: refs = {} } = useQuery({
    queryKey: key("entry-refs", branch),
    queryFn: () => EntryService.references(pid, undefined, branch),
    enabled: editable || canCreate || canReceive,
  });
  const [view, setView] = useState<"table" | "grid" | "batches">(initialView);
  const [q, setQ] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Partial<WsProduct> | null>(null);
  const [receiving, setReceiving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    pid: string;
    branch: string;
    products: WsProduct[];
  } | null>(null);
  const [selectionRevision, setSelectionRevision] = useState(0);
  const deleteRequest = useRef<{ payload: string; id: string } | null>(null);
  useEffect(() => {
    setPendingDelete(null);
  }, [pid, branch, canDelete]);
  useEffect(() => {
    setEditing(null);
    setReceiving(null);
  }, [branch]);

  const refresh = () => {
    // Reports, POS, import choices and dashboards also cache this business's stock.
    // Mark inactive views stale too, so reopening them never shows deleted inventory.
    void qc.invalidateQueries({ predicate: ({ queryKey }) => queryKey.includes(pid) });
  };
  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      refresh();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  const removeProducts = (ps: WsProduct[]) => {
    if (!canDelete || busy) return;
    const allowed = new Set(products.map((p) => p.id));
    const selected = [
      ...new Map(ps.filter((p) => allowed.has(p.id)).map((p) => [p.id, p])).values(),
    ];
    if (selected.length) setPendingDelete({ pid, branch, products: selected });
  };
  const confirmDelete = async (removeUnusedStock: boolean) => {
    if (
      !pendingDelete ||
      pendingDelete.pid !== pid ||
      pendingDelete.branch !== branch ||
      !canDelete ||
      busy
    )
      return;
    setBusy(true);
    try {
      const payload = JSON.stringify({
        pid,
        branch,
        ids: pendingDelete.products.map((p) => p.id).sort(),
        removeUnusedStock,
      });
      if (deleteRequest.current?.payload !== payload)
        deleteRequest.current = { payload, id: crypto.randomUUID() };
      const { deleted, archived = 0, kept, reasons } = await WorkspaceService.deleteProducts(
        pid,
        pendingDelete.products.map((p) => p.id),
        { branch: branch || null, removeUnusedStock, request: deleteRequest.current.id },
      );
      const detail = [
        reasons?.["stock"]
          ? `${reasons["stock"]} still have stock (enable unused import stock removal if appropriate)`
          : "",
        reasons?.["history"] ? `${reasons["history"]} have protected history or used stock` : "",
        reasons?.["other_branch"] ? `${reasons["other_branch"]} have stock in another branch` : "",
        reasons?.["not_found_or_access"] ? `${reasons["not_found_or_access"]} unavailable` : "",
      ]
        .filter(Boolean)
        .join("; ");
      if (deleted || archived)
        toast.success(
          ws.business_type === "pharmacy" && branch
            ? `Deleted ${deleted} product(s) from this branch${kept ? ` · ${kept} kept${detail ? `: ${detail}` : ""}` : ""}`
            : `Removed ${deleted + archived} product(s): ${deleted} deleted, ${archived} archived${kept ? ` · ${kept} kept${detail ? `: ${detail}` : ""}` : ""}`,
        );
      else
        toast.info(`${kept} product(s) could not be removed${detail ? `: ${detail}` : "."}`);
      setPendingDelete(null);
      deleteRequest.current = null;
      setSelectionRevision((v) => v + 1);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      refresh();
      setBusy(false);
    }
  };
  /** Full saved record for the edit form, with its latest stock batch details. */
  const editInitial = (id: string) => {
    const base = entryProducts.find((p) => p.id === id);
    if (!base) return undefined;
    const today = new Date().toISOString().slice(0, 10);
    const b = batches
      .filter((x) => x.product_id === id && (!branch || x.branch_id === branch))
      .sort((x, y) =>
        (y.received_date || y.created_at || "").localeCompare(
          x.received_date || x.created_at || "",
        ),
      )[0];
    const code = b ? (branches.find((x) => x.id === b.branch_id)?.code ?? "") : "";
    return {
      ...base,
      quantity: b && b.expiry_date >= today ? String(b.quantity) : "",
      branch_code: code || branches.find((x) => x.id === branch)?.code || "",
      batch_number: b?.batch_number ?? "",
      expiry_date: b?.expiry_date ?? "",
    };
  };
  const qty = (p: WsProduct) => (branch ? p.stock_by_branch[branch] || 0 : p.stock);
  const archivedCount = products.filter((p) => !p.is_active).length;
  const catalogueProducts = products.filter((p) => showArchived || p.is_active);
  const shown = catalogueProducts.filter((p) =>
    `${p.name} ${p.generic_name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()),
  );
  const gridSelection = useProductSelection(
    shown,
    JSON.stringify([pid, branch, q, view, showArchived, canDelete, selectionRevision]),
  );
  const branchName = (id: string | null) => branches.find((b) => b.id === id)?.name ?? "—";

  return (
    <div className="space-y-5">
      <SectionHeader
        title={
          ws.business_type === "pharmacy" && ws.account_type !== "other"
            ? "Medicines catalogue"
            : "Product catalogue"
        }
        subtitle={
          ws.business_type === "pharmacy"
            ? ws.account_type === "other"
              ? "Products, retail prices and branch stock."
              : "Medicines, retail prices, prescription requirements and branch stock."
            : "Products, prices and stock across your warehouses."
        }
        action={
          (editable || canCreate || canReceive) && (
            <div className="flex flex-wrap gap-2">
              <button
                className={ghostBtn}
                disabled={
                  !canReceive || !branch || !refs["product_sku"]?.length || !branches.length
                }
                onClick={() => setReceiving("")}
              >
                <PackagePlus className="w-4 h-4" /> Receive Stock
              </button>
              {onImport && (
                <button className={ghostBtn} onClick={onImport}>
                  <Upload className="w-4 h-4" /> Bulk Import
                </button>
              )}
              <button className={primaryBtn} disabled={!canCreate} onClick={() => setEditing({})}>
                <Plus className="w-4 h-4" /> Add Product
              </button>
            </div>
          )
        }
      />
      {editable && branches.length === 0 && (
        <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5 font-semibold">
          Add a branch first so you can receive stock into it.
        </div>
      )}
      <div className="flex gap-6 border-b border-slate-200 text-sm font-semibold">
        {(["grid", "table", "batches"] as const).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`pb-2.5 -mb-px border-b-2 ${view === v ? "border-blue-600 text-blue-700" : "border-transparent text-slate-600 hover:text-slate-900"}`}
          >
            {v === "grid" ? "Cards" : v === "table" ? "Product list" : "Batches"}
          </button>
        ))}
      </div>
      {archivedCount > 0 && view !== "batches" && (
        <button
          type="button"
          className={ghostBtn}
          aria-pressed={showArchived}
          onClick={() => {
            setShowArchived((value) => !value);
            setQ("");
          }}
        >
          {showArchived ? "Hide archived" : `Show archived (${archivedCount})`}
        </button>
      )}
      {view !== "table" && (
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
            <input
              className={`${inputCls.replace("w-full ", "")} pl-8 w-56`}
              placeholder="Search products"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>
      )}

      {view === "grid" && canDelete && !error && !isLoading && (
        <ProductBulkActions
          count={gridSelection.selected.length}
          total={gridSelection.total}
          disabled={busy}
          onSelectAll={gridSelection.selectAll}
          onClear={gridSelection.clear}
          onDelete={() => removeProducts(gridSelection.selected)}
        />
      )}
      {error ? (
        <Empty>{errorText(error)}</Empty>
      ) : isLoading ? (
        <Empty>Loading…</Empty>
      ) : view === "table" ? (
        <ProductsCanvas
          key={`${pid}:${branch}:${showArchived}`}
          clinical={ws.business_type === "pharmacy"}
          products={catalogueProducts}
          batches={batches}
          branches={branches}
          branch={branch}
          onBranchChange={setBranch}
          allowAll={allowAll}
          canViewBuying={buying}
          canViewSelling={selling}
          canValue={hasPermission(ws, "inventory.valuation")}
          canReceive={canReceive}
          canDelete={canDelete}
          canExport={hasPermission(ws, "products.export")}
          editable={editable}
          onEdit={(p) => setEditing(p)}
          onStock={(p) => setReceiving(p.id)}
          onBulkDelete={removeProducts}
          deleting={busy}
          selectionRevision={selectionRevision}
          onDeleteOutOfStock={removeProducts}
          onDelete={(p) => removeProducts([p])}
        />
      ) : view === "grid" ? (
        shown.length === 0 ? (
          <Empty>
            No inventory recorded in this branch. Receive stock from the organization catalogue to
            get started.
          </Empty>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3">
            {shown.map((p) => {
              const st = stockState(qty(p), p.min_stock_level);
              return (
                <div
                  key={p.id}
                  className={`${cardCls} overflow-hidden flex flex-col ${p.is_active ? "" : "opacity-50"}`}
                >
                  <div className="h-24 shrink-0 bg-slate-50 flex items-center justify-center relative">
                    {canDelete && (
                      <label className="absolute top-2 left-2 z-10 rounded-md bg-white p-2 shadow-sm">
                        <input
                          type="checkbox"
                          aria-label={`Select ${p.name} (${p.sku || p.id})`}
                          disabled={busy}
                          checked={gridSelection.ids.has(p.id)}
                          onChange={() => gridSelection.toggle(p.id)}
                        />
                      </label>
                    )}
                    {<ProductImage product={p} src={p.image_src} />}
                  </div>
                  <div className="p-2.5 space-y-1 flex-1 flex flex-col">
                    <div className="font-black text-slate-900 text-sm leading-tight">
                      {p.name} <ProductNewBadge product={p} />
                    </div>
                    {!p.is_active && (
                      <span className="self-start text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">
                        Archived · edit to restore
                      </span>
                    )}
                    <div className="text-[11px] text-slate-400">
                      {[p.strength, p.dosage_form].filter(Boolean).join(" ") || p.generic_name}
                    </div>
                    {(p.unit_of_measurement || p.packaging) && (
                      <div className="text-[11px] text-slate-500">
                        {[
                          p.unit_of_measurement && `Stock unit: ${p.unit_of_measurement}`,
                          p.packaging && `Pack: ${p.packaging}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    )}
                    <div className="text-sm font-black text-blue-600">
                      {selling ? `TZS ${formatNumber(p.selling_price)}` : "Price restricted"}
                    </div>
                    <span
                      className={`self-start text-[10px] font-bold px-2 py-0.5 rounded-md ${st === "out" ? "bg-rose-100 text-rose-700" : st === "low" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"}`}
                    >
                      {st === "out"
                        ? "Out of stock"
                        : `${qty(p)} in stock${st === "low" ? " · Low stock" : ""}`}
                    </span>
                    {editable && (
                      <div className="flex flex-wrap gap-1.5 pt-1 mt-auto">
                        <button className={ghostBtn} onClick={() => setEditing(p)}>
                          Edit
                        </button>
                        <button
                          className={ghostBtn}
                          disabled={!branches.length || p.product_type === 'Service'}
                          onClick={() => setReceiving(p.id)}
                        >
                          + Stock
                        </button>
                        <label className={ghostBtn}>
                          Photo
                          <input
                            aria-label={`Photo for ${p.name}`}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file)
                                void run(() => EntryService.photo(pid, p.id, file), "Photo saved");
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className={`${cardCls} p-5 overflow-x-auto`}>
          {batches.length === 0 ? (
            <Empty>No stock received yet.</Empty>
          ) : (
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 uppercase text-[10px] font-bold">
                  <th className="py-2">Product</th>
                  <th>Batch</th>
                  <th>Branch</th>
                  <th>Qty</th>
                  <th>Cost/unit</th>
                  <th>Expiry</th>
                  {canAdjust && <th />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches
                  .filter((b) => !branch || b.branch_id === branch)
                  .map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-md overflow-hidden bg-slate-100 flex items-center justify-center shrink-0">
                            {
                              <ProductImage
                                product={
                                  products.find((p) => p.id === b.product_id) ?? {
                                    name: b.product_name,
                                  }
                                }
                                src={products.find((p) => p.id === b.product_id)?.image_src}
                              />
                            }
                          </div>
                          {b.product_name}
                        </div>
                      </td>
                      <td>{b.batch_number}</td>
                      <td>{branchName(b.branch_id)}</td>
                      <td className="font-bold">{b.quantity}</td>
                      <td>{buying ? `TZS ${formatNumber(b.cost_per_unit)}` : "Restricted"}</td>
                      <td
                        className={
                          b.days_to_expiry <= EXPIRY_WARNING_DAYS ? "text-orange-600 font-bold" : ""
                        }
                      >
                        {formatDateDeterministic(b.expiry_date)}
                      </td>
                      {canAdjust && (
                        <td className="text-right">
                          <button
                            className={ghostBtn}
                            disabled={busy}
                            onClick={() => {
                              const v = prompt(
                                `New counted quantity for ${b.product_name} (${b.batch_number})`,
                                String(b.quantity),
                              );
                              if (v === null || isNaN(Number(v)) || Number(v) < 0) return;
                              void run(
                                () =>
                                  WorkspaceService.adjustBatch(
                                    pid,
                                    userId,
                                    b,
                                    Number(v),
                                    "Stock count",
                                  ),
                                "Stock adjusted",
                              );
                            }}
                          >
                            Adjust
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {pendingDelete &&
        canDelete &&
        pendingDelete.pid === pid &&
        pendingDelete.branch === branch && (
          <DeleteProductsDialog
            key={pendingDelete.products.map((p) => p.id).join()}
            products={pendingDelete.products}
            busy={busy}
            branchOwned={ws.business_type === "pharmacy"}
            canRemoveUnusedStock={canRemoveUnusedStock}
            onCancel={() => setPendingDelete(null)}
            onConfirm={(removeUnusedStock) => void confirmDelete(removeUnusedStock)}
            onPreview={(removeUnusedStock) =>
              WorkspaceService.previewProductDeletion(
                pid,
                pendingDelete.products.map((p) => p.id),
                branch || null,
                removeUnusedStock,
              )
            }
          />
        )}
      {editing && editing.id && !entryProducts.some((p) => p.id === editing.id) && (
        <Modal title="Edit product" onClose={() => setEditing(null)}>
          <Empty>Loading product…</Empty>
        </Modal>
      )}
      {editing && (!editing.id || entryProducts.some((p) => p.id === editing.id)) && (
        <EntryForm
          module="products"
          businessType={ws.business_type}
          initial={editing.id ? editInitial(editing.id) : undefined}
          existing={entryProducts}
          references={refs}
          onClose={() => setEditing(null)}
          onSave={async (row) => {
            if (!editing.id) {
              await EntryService.save(pid, "products", { ...row, branch_id: branch });
            } else {
              const stock = productStockEdit(row, editing.id, batches, branches);
              if (
                stock.kind !== "none" &&
                !hasPermission(
                  ws,
                  stock.kind === "correct" ? "inventory.adjust" : "inventory.receive",
                  stock.branchId,
                  true,
                )
              )
                throw new Error("You do not have permission to update stock in this branch");
              await EntryService.save(pid, "products", { ...row, branch_id: branch, quantity: "" }, editing.id);
              try {
                if (stock.kind === "correct")
                  await WorkspaceService.adjustBatch(
                    pid,
                    userId,
                    stock.batch,
                    stock.quantity,
                    "Counted stock updated from product edit",
                  );
                if (stock.kind === "receive") await EntryService.save(pid, "batches", stock.row);
              } catch (error) {
                throw new Error(
                  `Product details saved, but stock was not updated: ${errorText(error)}`,
                );
              } finally {
                refresh();
              }
            }
            toast.success(editing.id ? "Product and stock updated" : "Product added");
            refresh();
            void qc.invalidateQueries({ queryKey: ["entry", pid] });
          }}
        />
      )}
      {receiving !== null && (
        <EntryForm
          module="batches"
          initial={{
            product_sku: products.find((p) => p.id === receiving)?.sku ?? "",
            branch_code: branches.find((b) => b.id === branch)?.code ?? "",
          }}
          references={refs}
          onClose={() => setReceiving(null)}
          onSave={async (row) => {
            const target = branches.find(
              (b) => b.code.toLowerCase() === row["branch_code"]?.trim().toLowerCase(),
            );
            if (!target || target.id !== branch)
              throw new Error("Choose the selected receiving branch");
            const saved = await offline.capture({
              pharmacyId: pid,
              branchId: target.id,
              kind: "receive",
              payload: row,
              summary: `Receive ${row["quantity"]} × ${row["product_sku"]} (${target.name})`,
            });
            toast.success(
              saved.status === "synced"
                ? "Stock received"
                : "Stock receipt saved on device — pending sync/review",
            );
            refresh();
          }}
        />
      )}
    </div>
  );
}
