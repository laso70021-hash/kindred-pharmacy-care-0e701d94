import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { WorkspaceService } from "@/lib/pharmacy-service";
import { hasPermission } from "@/lib/access";
import { toDayKey } from "@/lib/date-range";
import {
  safeReportCsv,
  tanzaniaEndOfDay,
  type ProductPrices,
  type PriceHistoryRow,
} from "@/lib/workspace-history";
import type { Workspace } from "@/lib/pharmacy-types";
import { formatNumber, formatDateDeterministic } from "@/lib/utils";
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
const stamp = (date: string) =>
  new Date(date).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" });
const download = (name: string, rows: Record<string, unknown>[]) => {
  const url = URL.createObjectURL(
    new Blob([safeReportCsv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
export function HistoricalInventoryTab({
  ws,
  mode,
}: {
  ws: Workspace;
  mode: "valuation" | "prices";
}) {
  const scope = useInventoryScope(ws, false, mode === "prices"),
    qc = useQueryClient();
  const [day, setDay] = useState(() => toDayKey(new Date())),
    [product, setProduct] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<PriceHistoryRow | null>(null),
    [preview, setPreview] = useState<PriceHistoryRow | null>(null);
  const at = day
    ? new Date(Math.min(Date.parse(tanzaniaEndOfDay(day)), Date.now() - 1000)).toISOString()
    : new Date().toISOString();
  const valuation = useQuery({
    queryKey: scope.key("historical-valuation", `${scope.branch}:${day}`),
    queryFn: () => WorkspaceService.historicalValuation(ws.id, scope.branch || null, at),
    enabled: scope.ready && mode === "valuation" && !!day,
  });
  const history = useQuery({
    queryKey: scope.key("price-history", `${scope.branch}:${product}:${from}:${to}:${offset}`),
    queryFn: () =>
      WorkspaceService.priceHistory(
        ws.id,
        scope.branch || null,
        product || null,
        from ? from + "T00:00:00+03:00" : null,
        to ? new Date(Date.parse(tanzaniaEndOfDay(to)) + 1).toISOString() : null,
        offset,
      ),
    enabled: scope.ready && mode === "prices" && (!from || !to || from <= to),
  });
  const editable =
    hasPermission(ws, "products.edit", null, true) &&
    hasPermission(ws, "prices.buying", null) &&
    hasPermission(ws, "prices.selling", null);
  const openEdit = async (p: PriceHistoryRow) => {
    try {
      const current = await WorkspaceService.priceHistory(
        ws.id,
        scope.branch || null,
        p.product_id,
        null,
        null,
      );
      const row = current.rows[0];
      if (!row || row.after.cost_price == null || row.after.selling_price == null)
        throw Error("Current product prices are unavailable");
      setEditing(row);
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  return (
    <div className="space-y-5">
      <SectionHeader
        title={mode === "valuation" ? "Historical stock valuation" : "Price history"}
        subtitle="Verified recorded-time history. Older quantities and prices are never inferred from today’s values."
      />
      <div className="flex flex-wrap items-end gap-3">
        <InventoryBranchSelect
          branches={scope.branches}
          value={scope.branch}
          onChange={(id) => {
            scope.setBranch(id);
            setOffset(0);
          }}
          allowAll={scope.allowAll}
          className={`${inputCls} sm:max-w-xs`}
        />
        {mode === "valuation" ? (
          <Field label="As of day (Tanzania time)">
            <input
              type="date"
              required
              max={toDayKey(new Date())}
              className={inputCls}
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </Field>
        ) : (
          <>
            <Field label="Product">
              <select
                className={inputCls}
                value={product}
                onChange={(e) => {
                  setProduct(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">All permitted products</option>
                {scope.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="From">
              <input
                type="date"
                className={inputCls}
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setOffset(0);
                }}
              />
            </Field>
            <Field label="To">
              <input
                type="date"
                className={inputCls}
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setOffset(0);
                }}
              />
            </Field>
          </>
        )}
      </div>
      {mode === "valuation" ? (
        valuation.error ? (
          <p role="alert">{errorText(valuation.error)}</p>
        ) : valuation.isPending ? (
          <Empty>Loading historical valuation…</Empty>
        ) : (
          valuation.data && (
            <>
              <p className="text-xs text-slate-500">
                Coverage starts:{" "}
                {valuation.data.coverage_start
                  ? stamp(valuation.data.coverage_start)
                  : "Not recorded"}
                . As of: {stamp(valuation.data.as_of)}.
              </p>
              <p className="text-sm">{valuation.data.notice}</p>
              {!valuation.data.available ? (
                <Empty>No verified valuation is available for this date.</Empty>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <strong className="text-xl">
                      TZS {formatNumber(valuation.data.total ?? 0)}
                    </strong>
                    {hasPermission(ws, "reports.export", scope.branch || null) && (
                      <button
                        className={ghostBtn}
                        onClick={() =>
                          download(
                            "historical-valuation.csv",
                            valuation.data!.rows.map((r) => ({
                              Product: r.name,
                              SKU: r.sku,
                              Batch: r.batch,
                              Quantity: r.quantity,
                              Unit_cost: r.unit_cost,
                              Value: r.value,
                              Expiry: r.expiry,
                              As_of: valuation.data!.as_of,
                            })),
                          )
                        }
                      >
                        <Download className="h-4 w-4" />
                        Export
                      </button>
                    )}
                  </div>
                  <div className={`${cardCls} overflow-auto`}>
                    <table className="w-full min-w-[650px] text-left text-xs">
                      <thead>
                        <tr className="border-b">
                          <th className="p-3">Product</th>
                          <th>Batch</th>
                          <th>Quantity</th>
                          <th>Unit cost</th>
                          <th>Stock value</th>
                          <th>Expiry</th>
                        </tr>
                      </thead>
                      <tbody>
                        {valuation.data.rows.map((r) => (
                          <tr key={r.id} className="border-b">
                            <td className="p-3">{r.name}</td>
                            <td>{r.batch}</td>
                            <td>{formatNumber(r.quantity)}</td>
                            <td>{formatNumber(r.unit_cost)}</td>
                            <td>{formatNumber(r.value)}</td>
                            <td>{formatDateDeterministic(r.expiry)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )
        )
      ) : history.error ? (
        <p role="alert">{errorText(history.error)}</p>
      ) : history.isPending ? (
        <Empty>Loading price history…</Empty>
      ) : (
        history.data && (
          <>
            <p className="text-xs text-slate-500">
              Coverage starts:{" "}
              {history.data.coverage_start ? stamp(history.data.coverage_start) : "Not recorded"}.
              Baseline entries identify the first verified prices.
            </p>
            <div className={`${cardCls} overflow-auto`}>
              <table className="w-full min-w-[800px] text-left text-xs">
                <thead>
                  <tr className="border-b">
                    <th className="p-3">Recorded at</th>
                    <th>Product</th>
                    <th>Operation / actor</th>
                    <th>Before</th>
                    <th>After</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {history.data.rows.map((r) => (
                    <tr key={r.id} className="border-b">
                      <td className="p-3">{stamp(r.at)}</td>
                      <td>{r.name}</td>
                      <td>
                        {r.kind}
                        <small className="block">{r.actor}</small>
                      </td>
                      <td>
                        <PriceValues values={r.before} />
                      </td>
                      <td>
                        <PriceValues values={r.after} />
                      </td>
                      <td>
                        <button className={ghostBtn} onClick={() => setPreview(r)}>
                          <Eye className="h-3 w-3" />
                          Preview
                        </button>
                        {editable && (
                          <button className={ghostBtn} onClick={() => void openEdit(r)}>
                            <Pencil className="h-3 w-3" />
                            Edit current prices
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!history.data.rows.length && <Empty>No price records match these filters.</Empty>}
            </div>
            <div className="flex gap-3 items-center text-xs">
              <button
                className={ghostBtn}
                disabled={!offset}
                onClick={() => setOffset((v) => Math.max(0, v - 100))}
              >
                Previous
              </button>
              <span>{history.data.total} records</span>
              <button
                className={ghostBtn}
                disabled={offset + 100 >= history.data.total}
                onClick={() => setOffset((v) => v + 100)}
              >
                Next
              </button>
              {hasPermission(ws, "reports.export", scope.branch || null) && (
                <button
                  className={ghostBtn}
                  onClick={() =>
                    download(
                      "price-history-page.csv",
                      history.data!.rows.map((r) => ({
                        Product: r.name,
                        Recorded_at: r.at,
                        Operation: r.kind,
                        Actor: r.actor,
                        ...Object.fromEntries(
                          Object.entries(r.before).map(([k, v]) => ["Before_" + k, v]),
                        ),
                        ...Object.fromEntries(
                          Object.entries(r.after).map(([k, v]) => ["After_" + k, v]),
                        ),
                      })),
                    )
                  }
                >
                  <Download className="h-3 w-3" />
                  Export this page
                </button>
              )}
            </div>
          </>
        )
      )}
      {preview && (
        <Modal title="Price change preview" onClose={() => setPreview(null)} contained>
          <div className="overflow-auto p-5 space-y-3">
            <h4 className="font-bold">{preview.name}</h4>
            <p>
              {stamp(preview.at)} · {preview.actor}
            </p>
            <p className="text-xs text-slate-500">Before</p>
            <PriceValues values={preview.before} />
            <p className="text-xs text-slate-500">After</p>
            <PriceValues values={preview.after} />
          </div>
        </Modal>
      )}
      {editing && (
        <PriceEditor
          key={editing.product_id}
          ws={ws}
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void qc.invalidateQueries({ queryKey: ["ws", ws.id] });
          }}
        />
      )}
    </div>
  );
}
function PriceValues({ values }: { values: Partial<ProductPrices> }) {
  return (
    <div>
      {Object.entries(values).map(([key, value]) => (
        <div key={key}>
          {key === "cost_price" ? "Buy" : key === "selling_price" ? "Retail" : "Wholesale"}:{" "}
          {value == null ? "—" : `TZS ${formatNumber(Number(value))}`}
        </div>
      ))}
    </div>
  );
}
function PriceEditor({
  ws,
  row,
  onClose,
  onSaved,
}: {
  ws: Workspace;
  row: PriceHistoryRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const expected = {
    cost_price: Number(row.after.cost_price),
    selling_price: Number(row.after.selling_price),
    wholesale_price: row.after.wholesale_price == null ? null : Number(row.after.wholesale_price),
  };
  const [prices, setPrices] = useState(expected),
    [reason, setReason] = useState(""),
    [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [attempt, setAttempt] = useState<{ body: string; key: string } | null>(null);
  return (
    <Modal
      title={review ? "Preview price change" : "Edit current prices"}
      onClose={() => {
        if (!busy) onClose();
      }}
      contained
    >
      <form
        className="flex min-h-0 flex-col"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!review) {
            setReview(true);
            return;
          }
          const body = JSON.stringify({ prices, reason }),
            key = attempt?.body === body ? attempt.key : crypto.randomUUID();
          setAttempt({ body, key });
          setBusy(true);
          try {
            await WorkspaceService.changePrices(
              ws.id,
              row.product_id,
              expected,
              prices,
              reason,
              key,
            );
            toast.success("Prices saved with history");
            onSaved();
          } catch (e) {
            toast.error(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={review || busy} className="overflow-auto p-5 space-y-3">
          <p className="font-bold">{row.name}</p>
          {(
            [
              "cost_price",
              "selling_price",
              ...(ws.business_type === "supplier" ? ["wholesale_price"] : []),
            ] as (keyof ProductPrices)[]
          ).map((key) => (
            <Field
              key={key}
              label={
                key === "cost_price"
                  ? "Buying price"
                  : key === "selling_price"
                    ? "Retail price"
                    : "Wholesale price (blank uses retail)"
              }
            >
              <input
                type="number"
                min="0"
                step="0.01"
                max="999999999999"
                required={key !== "wholesale_price"}
                className={inputCls}
                value={prices[key] ?? ""}
                onChange={(e) =>
                  setPrices((v) => ({
                    ...v,
                    [key]:
                      e.target.value === "" && key === "wholesale_price"
                        ? null
                        : Number(e.target.value),
                  }))
                }
              />
            </Field>
          ))}
          <Field label="Reason">
            <textarea
              required
              maxLength={2000}
              className={inputCls}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </fieldset>
        <footer className="shrink-0 border-t p-4 flex justify-end gap-2">
          {review && (
            <button
              type="button"
              className={ghostBtn}
              disabled={busy}
              onClick={() => setReview(false)}
            >
              Edit
            </button>
          )}
          <button className={primaryBtn} disabled={busy}>
            {busy ? "Saving…" : review ? "Save prices" : "Preview"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
