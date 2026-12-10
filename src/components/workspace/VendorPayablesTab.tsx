import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil, Plus, Download, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { hasPermission } from "@/lib/access";
import { WorkspaceService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import type {
  VendorInvoice,
  VendorSource,
  VendorPayables,
  VendorSettlement,
  PlatformPayable,
} from "@/lib/workspace-history";
import { safeReportCsv } from "@/lib/workspace-history";
import { toDayKey } from "@/lib/date-range";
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
type Action = "register" | "payment" | "refund" | "credit" | "edit" | "reverse";
type Editor = {
  action: Action;
  invoice?: VendorInvoice;
  source?: VendorSource;
  settlement?: VendorSettlement;
};
export function VendorPayablesTab({
  ws,
  onOpenOrder,
}: {
  ws: Workspace;
  onOpenOrder?: (id: string) => void;
}) {
  const scope = useInventoryScope(ws, true, false),
    qc = useQueryClient();
  const [editor, setEditor] = useState<Editor | null>(null),
    [preview, setPreview] = useState<VendorInvoice | PlatformPayable | null>(null),
    [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: scope.key("vendor-payables", scope.branch),
    queryFn: () => WorkspaceService.vendorPayables(ws.id, scope.branch || null),
    enabled: scope.ready && !!scope.branch,
  });
  const data = query.data,
    editable = hasPermission(ws, "finance.reconcile", scope.branch || null, true),
    today = toDayKey(new Date());
  const invoices = (data?.invoices ?? []).filter((v) =>
      `${v.number} ${v.vendor}`.toLowerCase().includes(search.toLowerCase()),
    ),
    shared = (data?.platform ?? []).filter((v) =>
      `${v.number} ${v.vendor}`.toLowerCase().includes(search.toLowerCase()),
    );
  const balances = [...invoices, ...shared];
  const saved = () => {
    setEditor(null);
    setPreview(null);
    void qc.invalidateQueries({ queryKey: ["ws", ws.id, "vendor-payables"] });
    void qc.invalidateQueries({ queryKey: ["ws", ws.id, "operational-report"] });
  };
  const exportRows = () => {
    const rows = balances.map((v) => ({
      Vendor: v.vendor,
      Invoice: v.number,
      Amount: v.amount,
      Balance: v.balance,
      Source: "readonly" in v ? "Platform order" : v.source_kind,
      Due: "due_date" in v ? v.due_date : "",
    }));
    const url = URL.createObjectURL(
      new Blob([safeReportCsv(rows)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "vendor-payables.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="space-y-5">
      <SectionHeader
        title="Vendor payables"
        subtitle="Verified bills, payments, credit notes and vendor refunds. Marketplace obligations stay connected to the original order."
        action={
          <div className="flex flex-wrap gap-2">
            {editable && (
              <button
                className={primaryBtn}
                disabled={!scope.branch || !data}
                onClick={() => setEditor({ action: "register" })}
              >
                <Plus className="h-4 w-4" />
                Register vendor bill
              </button>
            )}
            {hasPermission(ws, "reports.export", scope.branch || null) && (
              <button className={ghostBtn} disabled={!balances.length} onClick={exportRows}>
                <Download className="h-4 w-4" />
                Export
              </button>
            )}
          </div>
        }
      />
      <div className="flex flex-wrap gap-3">
        <InventoryBranchSelect
          branches={scope.branches}
          value={scope.branch}
          onChange={(id) => {
            setEditor(null);
            setPreview(null);
            scope.setBranch(id);
          }}
          allowAll={false}
          className={`${inputCls} sm:max-w-xs`}
        />
        <input
          type="search"
          aria-label="Search vendor invoices"
          placeholder="Vendor or invoice number"
          className={`${inputCls} sm:max-w-xs`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {query.error ? (
        <p role="alert">{errorText(query.error)}</p>
      ) : !scope.branch ? (
        <Empty>Choose an assigned branch.</Empty>
      ) : query.isPending ? (
        <Empty>Loading vendor payables…</Empty>
      ) : (
        data && (
          <>
            <p className="text-xs text-slate-500">{data.notice}</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                ["Verified outstanding", balances.reduce((n, v) => n + Math.max(0, v.balance), 0)],
                ["Vendor credit", balances.reduce((n, v) => n + Math.max(0, -v.balance), 0)],
                [
                  "Overdue external bills",
                  invoices
                    .filter((v) => v.due_date < today)
                    .reduce((n, v) => n + Math.max(0, v.balance), 0),
                ],
              ].map(([label, value]) => (
                <div key={label} className={`${cardCls} p-4`}>
                  <p className="text-xs text-slate-500">{label}</p>
                  <strong className="text-xl">TZS {formatNumber(Number(value))}</strong>
                </div>
              ))}
            </div>
            <section className={`${cardCls} overflow-auto`}>
              <h3 className="p-4 font-bold">External vendor bills</h3>
              <table className="w-full min-w-[850px] text-left text-xs">
                <thead>
                  <tr className="border-b">
                    <th className="px-4 py-2">Invoice / vendor</th>
                    <th>Issued / due</th>
                    <th>Invoice amount</th>
                    <th>Verified prior payment</th>
                    <th>Source credit</th>
                    <th>Balance</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((v) => (
                    <tr key={v.id} className="border-b">
                      <td className="p-4 font-bold">
                        {v.number}
                        <small className="block font-normal">{v.vendor}</small>
                      </td>
                      <td>
                        {formatDateDeterministic(v.issued_date)}
                        <small className="block">Due {formatDateDeterministic(v.due_date)}</small>
                      </td>
                      <td>{formatNumber(v.amount)}</td>
                      <td>{formatNumber(v.paid_before)}</td>
                      <td>{formatNumber(v.source_credit)}</td>
                      <td className="font-bold">{formatNumber(v.balance)}</td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          <button className={ghostBtn} onClick={() => setPreview(v)}>
                            <Eye className="h-3 w-3" />
                            Preview
                          </button>
                          {editable && (
                            <>
                              <button
                                className={ghostBtn}
                                onClick={() => setEditor({ action: "edit", invoice: v })}
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                              {v.balance > 0 && (
                                <button
                                  className={ghostBtn}
                                  onClick={() => setEditor({ action: "payment", invoice: v })}
                                >
                                  Record payment
                                </button>
                              )}
                              {v.balance < 0 && (
                                <button
                                  className={ghostBtn}
                                  onClick={() => setEditor({ action: "refund", invoice: v })}
                                >
                                  Record vendor refund
                                </button>
                              )}
                              <button
                                className={ghostBtn}
                                onClick={() => setEditor({ action: "credit", invoice: v })}
                              >
                                Credit note
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!invoices.length && (
                <Empty>No registered external vendor bills in this branch.</Empty>
              )}
            </section>
            <section className={`${cardCls} overflow-auto`}>
              <h3 className="p-4 font-bold">Platform vendor orders</h3>
              <table className="w-full min-w-[650px] text-left text-xs">
                <thead>
                  <tr className="border-b">
                    <th className="p-3">Invoice / vendor</th>
                    <th>Amount</th>
                    <th>Paid</th>
                    <th>Credit / refunded</th>
                    <th>Balance</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shared.map((v) => (
                    <tr key={v.id} className="border-b">
                      <td className="p-3">
                        {v.number}
                        <small className="block">{v.vendor}</small>
                      </td>
                      <td>{formatNumber(v.amount)}</td>
                      <td>{formatNumber(v.paid)}</td>
                      <td>
                        {formatNumber(v.credit)} / {formatNumber(v.refunded)}
                      </td>
                      <td>{formatNumber(v.balance)}</td>
                      <td>
                        <button className={ghostBtn} onClick={() => setPreview(v)}>
                          <Eye className="h-3 w-3" />
                          Preview
                        </button>
                        {onOpenOrder && (
                          <button className={ghostBtn} onClick={() => onOpenOrder(v.order_id)}>
                            Open original order
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!shared.length && <Empty>No posted platform vendor orders in this branch.</Empty>}
            </section>
            <section className={`${cardCls} p-4 space-y-3`}>
              <h3 className="font-bold">Receipts awaiting payment-history review</h3>
              <p className="text-xs text-slate-500">
                These receipts are not assumed to be unpaid. Verify prior payments before adding a
                balance.
              </p>
              {data.sources
                .filter((s) => !s.branch_id || s.branch_id === scope.branch)
                .map((s) => (
                  <div
                    key={`${s.source_kind}:${s.source_id}`}
                    className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-sm"
                  >
                    <div>
                      <strong>{s.number}</strong> · {s.vendor} · TZS {formatNumber(s.amount)}
                    </div>
                    {editable && (
                      <button
                        className={ghostBtn}
                        onClick={() => setEditor({ action: "register", source: s })}
                      >
                        Review prior payments
                      </button>
                    )}
                  </div>
                ))}
            </section>
          </>
        )
      )}
      {editor && data && (
        <VendorForm
          key={`${scope.branch}:${editor.action}:${editor.invoice?.id ?? editor.source?.source_id ?? "new"}`}
          ws={ws}
          branch={scope.branch}
          editor={editor}
          data={data}
          onClose={() => setEditor(null)}
          onSaved={saved}
        />
      )}
      {preview && (
        <Modal title="Vendor invoice preview" onClose={() => setPreview(null)} contained>
          <div className="overflow-auto p-5 space-y-4 text-sm">
            <h4 className="font-bold">
              {preview.number} · {preview.vendor}
            </h4>
            <p>
              Invoice: TZS {formatNumber(preview.amount)} · Balance: TZS{" "}
              {formatNumber(preview.balance)}
            </p>
            {"readonly" in preview ? (
              <p>
                Linked platform order · {preview.status}. Payments and returns use the original
                order.
              </p>
            ) : (
              <>
                <p>
                  Due {formatDateDeterministic(preview.due_date)} · {preview.note}
                </p>
                <h4 className="font-bold">Settlements and reversals</h4>
                {preview.settlements.map((e) => {
                  const reversed = preview.settlements.some((r) => r.reverses === e.id);
                  return (
                    <div
                      key={e.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
                    >
                      <div>
                        <p>
                          {e.reverses ? "Reversal of " : ""}
                          {e.kind} · TZS {formatNumber(e.amount)} · {e.method}
                        </p>
                        <p className="text-xs">
                          {formatDateDeterministic(e.paid_date)} · {e.reference} ·{" "}
                          {reversed ? "Reversed" : e.note}
                        </p>
                      </div>
                      {editable && !e.reverses && !reversed && (
                        <button
                          className={ghostBtn}
                          onClick={() => {
                            setPreview(null);
                            setEditor({ action: "reverse", invoice: preview, settlement: e });
                          }}
                        >
                          <Undo2 className="h-3 w-3" />
                          Reverse with reason
                        </button>
                      )}
                    </div>
                  );
                })}
                <h4 className="font-bold">Audit history</h4>
                {preview.history.map((h) => (
                  <p key={h.id} className="text-xs">
                    {formatDateDeterministic(h.created_at)} · {h.action} ·{" "}
                    {String(h.details.request?.["note"] ?? "")}
                  </p>
                ))}
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
function VendorForm({
  ws,
  branch,
  editor,
  data,
  onClose,
  onSaved,
}: {
  ws: Workspace;
  branch: string;
  editor: Editor;
  data: VendorPayables;
  onClose: () => void;
  onSaved: () => void;
}) {
  const source = editor.source,
    invoice = editor.invoice,
    register = editor.action === "register",
    edit = editor.action === "edit",
    reverse = editor.action === "reverse";
  const [vendor, setVendor] = useState(source?.vendor_id ?? ""),
    [number, setNumber] = useState(source?.number ?? ""),
    [amount, setAmount] = useState(source ? String(source.amount) : ""),
    [issued, setIssued] = useState(source?.issued_date ?? toDayKey(new Date())),
    [due, setDue] = useState(invoice?.due_date ?? toDayKey(new Date())),
    [prior, setPrior] = useState(""),
    [note, setNote] = useState(invoice?.note ?? ""),
    [method, setMethod] = useState(editor.action === "credit" ? "credit_note" : "cash"),
    [reference, setReference] = useState(""),
    [paidDate, setPaidDate] = useState(() => toDayKey(new Date())),
    [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [attempt, setAttempt] = useState<{ body: string; key: string } | null>(null);
  const title = {
    register: "Register vendor bill",
    payment: "Record vendor payment",
    refund: "Record vendor refund",
    credit: "Record vendor credit note",
    edit: "Edit vendor bill details",
    reverse: "Reverse settlement",
  }[editor.action];
  return (
    <Modal
      title={review ? "Preview · " + title : title}
      onClose={() => {
        if (!busy) onClose();
      }}
      contained
    >
      <form
        className="flex min-h-0 flex-col"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          if (!review) {
            setReview(true);
            return;
          }
          let payload: Record<string, unknown>;
          if (register)
            payload = {
              source_kind: source?.source_kind ?? "manual",
              source_id: source?.source_id ?? null,
              vendor_id: vendor,
              number,
              amount: Number(amount),
              issued_date: issued,
              due_date: due,
              paid_before: Number(prior),
              note,
            };
          else if (edit)
            payload = { invoice_id: invoice!.id, revision: invoice!.revision, due_date: due, note };
          else if (reverse)
            payload = { invoice_id: invoice!.id, settlement_id: editor.settlement!.id, note };
          else
            payload = {
              invoice_id: invoice!.id,
              amount: Number(amount),
              method,
              reference,
              paid_date: paidDate,
              note,
            };
          const body = JSON.stringify(payload),
            key = attempt?.body === body ? attempt.key : crypto.randomUUID();
          setAttempt({ body, key });
          setBusy(true);
          try {
            await WorkspaceService.vendorAction(ws.id, branch, editor.action, payload, key);
            toast.success("Vendor ledger saved");
            onSaved();
          } catch (e) {
            toast.error(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={review || busy} className="overflow-auto p-5 space-y-3">
          {invoice && (
            <p className="text-sm font-bold">
              {invoice.vendor} · {invoice.number} · Balance TZS {formatNumber(invoice.balance)}
            </p>
          )}
          {register && (
            <>
              <Field label="Vendor">
                <select
                  required
                  disabled={!!source}
                  className={inputCls}
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                >
                  <option value="">Choose a vendor contact</option>
                  {data.vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Vendor invoice number">
                <input
                  required
                  maxLength={100}
                  readOnly={!!source}
                  className={inputCls}
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                />
              </Field>
              <Field label="Invoice issue date">
                <input
                  required
                  readOnly={!!source}
                  type="date"
                  className={inputCls}
                  value={issued}
                  onChange={(e) => setIssued(e.target.value)}
                />
              </Field>
            </>
          )}
          {(register || (!edit && !reverse)) && (
            <Field label={register ? "Invoice amount (TZS)" : "Settlement amount (TZS)"}>
              <input
                required
                readOnly={register && !!source}
                type="number"
                step="0.01"
                min="0.01"
                max={
                  register
                    ? 999999999999
                    : editor.action === "payment"
                      ? Math.max(0, invoice!.balance)
                      : editor.action === "refund"
                        ? Math.max(0, -invoice!.balance)
                        : invoice!.amount
                }
                className={inputCls}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
          )}
          {(register || edit) && (
            <Field label="Due date">
              <input
                required
                type="date"
                min={register ? issued : invoice!.issued_date}
                className={inputCls}
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </Field>
          )}
          {register && (
            <Field
              label="Verified payments made before registration (enter 0 if none)"
              hint="Check payment evidence; the system does not assume old bills were unpaid."
            >
              <input
                required
                type="number"
                step="0.01"
                min="0"
                max={Number(amount) || 999999999999}
                className={inputCls}
                value={prior}
                onChange={(e) => setPrior(e.target.value)}
              />
            </Field>
          )}
          {!register && !edit && !reverse && (
            <>
              <Field label="Method">
                <select
                  className={inputCls}
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  {(editor.action === "credit"
                    ? ["credit_note"]
                    : ["cash", "bank", "mpesa", "tigopesa", "airtel", "card"]
                  ).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Payment / credit-note reference">
                <input
                  required
                  maxLength={200}
                  className={inputCls}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </Field>
              <Field label="Date">
                <input
                  required
                  type="date"
                  min={invoice!.issued_date}
                  max={toDayKey(new Date())}
                  className={inputCls}
                  value={paidDate}
                  onChange={(e) => setPaidDate(e.target.value)}
                />
              </Field>
            </>
          )}
          {reverse && (
            <p className="text-sm">
              Reverse {editor.settlement!.kind} of TZS {formatNumber(editor.settlement!.amount)}.
              The original entry remains in the history.
            </p>
          )}
          <Field label="Evidence / reason">
            <textarea
              required
              maxLength={2000}
              className={inputCls}
              value={note}
              onChange={(e) => setNote(e.target.value)}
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
            {busy ? "Saving…" : review ? "Save to vendor ledger" : "Preview"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
