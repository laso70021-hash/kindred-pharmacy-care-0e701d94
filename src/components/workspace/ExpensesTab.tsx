import { useOffline } from "@/components/pwa/OfflineProvider";
import { useAuth } from "@/hooks/useAuth";
import { hasPermission } from "@/lib/access";
import { needsLocalProjection } from "@/lib/offline-inventory";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2, Eye, Pencil } from "lucide-react";
import { WorkspaceService } from "@/lib/pharmacy-service";
import type { Workspace, WsExpense } from "@/lib/pharmacy-types";
import { filterByRange, toDayKey, type DateRange } from "@/lib/date-range";
import { can } from "@/lib/workspace";
import { formatNumber, formatDateDeterministic } from "@/lib/utils";
import { cardCls, Empty, Modal, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

const CATEGORIES = [
  "Rent",
  "Salaries",
  "Utilities",
  "Transport",
  "Licences & fees",
  "Maintenance",
  "Marketing",
  "Other",
];

export function ExpensesTab({
  ws,
  userId,
  range,
  readOnly = false,
}: {
  ws: Workspace;
  userId: string;
  range: DateRange | null;
  readOnly?: boolean;
}) {
  const pid = ws.id;
  const offline = useOffline();
  const { user } = useAuth();
  const qc = useQueryClient();
  const editable = !readOnly && can(ws, "manageExpenses", ws.status);
  const {
    data: recorded = [],
    isLoading,
    dataUpdatedAt,
  } = useQuery({
    queryKey: ["ws", pid, "expenses", user?.id ?? "", ws.role, ws.access?.revision ?? ""],
    queryFn: () => WorkspaceService.getExpenses(pid),
    enabled: hasPermission(ws, "reports.finance", null),
  });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<WsExpense | null>(null);
  const [preview, setPreview] = useState<WsExpense | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = offline.operations
    .filter(
      (o) =>
        o.kind === "expense" &&
        o.pharmacyId === pid &&
        needsLocalProjection(o, dataUpdatedAt) &&
        !recorded.some((e) => e.id === (o.serverId ?? o.id)),
    )
    .map((o) => ({
      id: o.id,
      category: String(o.payload["category"]),
      payment_method: String(o.payload["payment_method"] ?? ""),
      amount: Number(o.payload["amount"]),
      description: String(o.payload["description"] || "") + " · Pending sync",
      expense_date: String(o.payload["expense_date"]),
      created_at: o.capturedAt,
      pending: true,
    }));
  const all = [...pending, ...recorded];
  const expenses = filterByRange(all, (e) => e.expense_date, range);
  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const byCategory = new Map<string, number>();
  for (const e of expenses)
    byCategory.set(e.category, (byCategory.get(e.category) || 0) + e.amount);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      void qc.invalidateQueries({ queryKey: ["ws", pid, "expenses"] });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <strong className="text-sm">Total expenses · TZS {formatNumber(total)}</strong>
        {editable && (
          <button className={primaryBtn} onClick={() => setAdding(true)}>
            <Plus className="w-3.5 h-3.5" /> Add expense
          </button>
        )}
      </div>
      {byCategory.size > 0 && (
        <div className="flex flex-wrap gap-2">
          {[...byCategory.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([c, v]) => (
              <span
                key={c}
                className="text-xs font-bold bg-white border border-slate-200 rounded-full px-3 py-1 text-slate-700"
              >
                {c}: TZS {formatNumber(v)}
              </span>
            ))}
        </div>
      )}
      <div className={`${cardCls} p-5 overflow-x-auto`}>
        {isLoading ? (
          <Empty>Loading…</Empty>
        ) : expenses.length === 0 ? (
          <Empty>No expenses in the selected dates.</Empty>
        ) : (
          <table className="w-full text-left text-xs min-w-[520px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 uppercase text-[10px] font-bold">
                <th className="py-2">Date</th>
                <th className="py-2">Pay method</th>
                <th className="py-2">Category</th>
                <th className="py-2">Description</th>
                <th className="py-2 text-right">Amount</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((e) => (
                <tr key={e.id}>
                  <td className="py-2.5 text-slate-500">
                    {formatDateDeterministic(e.expense_date)}
                  </td>
                  <td className="py-2.5">{e.payment_method?.toUpperCase() || "—"}</td>
                  <td className="py-2.5 font-bold text-slate-900">{e.category}</td>
                  <td className="py-2.5 text-slate-600">{e.description || "—"}</td>
                  <td className="py-2.5 text-right font-bold text-rose-600">
                    TZS {formatNumber(e.amount)}
                  </td>
                  <td className="py-2.5 text-right">
                    <button className={ghostBtn} onClick={() => setPreview(e)}>
                      <Eye className="w-3 h-3" /> Preview
                    </button>
                    {editable && (
                      <>
                        <button
                          className={ghostBtn}
                          disabled={
                            !!(e as { pending?: boolean }).pending || busy || !navigator.onLine
                          }
                          onClick={() => setEditing(e)}
                        >
                          <Pencil className="w-3 h-3" /> Edit
                        </button>
                        <button
                          className={ghostBtn}
                          aria-label="Delete expense"
                          disabled={
                            !!(e as { pending?: boolean }).pending || busy || !navigator.onLine
                          }
                          onClick={() =>
                            confirm("Delete this expense?") &&
                            void run(() => WorkspaceService.deleteExpense(e.id), "Expense deleted")
                          }
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {adding && (
        <ExpenseForm
          busy={busy}
          onClose={() => {
            if (!busy) setAdding(false);
          }}
          onSave={(input) =>
            void run(async () => {
              await offline.capture({
                pharmacyId: pid,
                branchId: null,
                kind: "expense",
                payload: input,
                summary: `Expense · ${input.category} · TZS ${formatNumber(input.amount)}`,
              });
              setAdding(false);
            }, "Expense saved; synchronization runs automatically")
          }
        />
      )}
      {editing && (
        <ExpenseForm
          initial={editing}
          busy={busy}
          onClose={() => {
            if (!busy) setEditing(null);
          }}
          onSave={(input) =>
            void run(async () => {
              await WorkspaceService.updateExpense(pid, editing.id, input);
              setEditing(null);
            }, "Expense updated")
          }
        />
      )}
      {preview && (
        <Modal title="Expense preview" onClose={() => setPreview(null)} contained>
          <dl className="overflow-auto p-5 space-y-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Date</dt>
              <dd>{formatDateDeterministic(preview.expense_date)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Pay method</dt>
              <dd>{preview.payment_method?.toUpperCase() || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Category</dt>
              <dd>{preview.category}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Amount</dt>
              <dd>TZS {formatNumber(preview.amount)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Description</dt>
              <dd>{preview.description || "—"}</dd>
            </div>
          </dl>
        </Modal>
      )}
    </div>
  );
}

function ExpenseForm({
  busy,
  onClose,
  onSave,
  initial,
}: {
  busy: boolean;
  onClose: () => void;
  onSave: (input: {
    payment_method: string;
    category: string;
    amount: number;
    description: string;
    expense_date: string;
  }) => void;
  initial?: WsExpense;
}) {
  const [category, setCategory] = useState(initial?.category ?? "");
  const [method, setMethod] = useState(initial?.payment_method ?? "");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [date, setDate] = useState(() => initial?.expense_date ?? toDayKey(new Date()));
  return (
    <Modal title={initial ? "Edit Expense" : "Add Expense"} onClose={onClose} contained compact>
      <form
        className="flex min-h-0 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          const value = Number(amount);
          if (busy || !method || !category || !value || value <= 0) return;
          onSave({
            payment_method: method,
            category,
            amount: value,
            description: description.trim(),
            expense_date: date,
          });
        }}
      >
        <fieldset
          disabled={busy}
          className="min-h-0 overflow-y-auto p-5 space-y-4 text-sm text-slate-600 [&>label]:grid [&>label]:gap-2 sm:[&>label]:grid-cols-[9rem_minmax(0,1fr)] sm:[&>label]:items-center sm:[&>label]:gap-7 sm:[&_span]:text-right [&_input]:rounded [&_select]:rounded [&_input]:bg-slate-50 [&_select]:bg-slate-50 [&_input]:h-11 [&_select]:h-11 [&_b]:text-red-500"
        >
          <label>
            <span>
              Date<b aria-hidden="true">*</b>
            </span>
            <input
              type="date"
              required
              className={inputCls}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            <span>
              Pay Method <b aria-hidden="true">*</b>
            </span>
            <select
              required
              className={inputCls}
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="" disabled>
                Select method
              </option>
              {["cash", "mobile", "bank", "cheque", "others"].map((m) => (
                <option key={m} value={m}>
                  {m.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>
              Amount (TZS)<b aria-hidden="true">*</b>
            </span>
            <input
              type="number"
              min={1}
              required
              className={inputCls}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            <span>
              Category<b aria-hidden="true">*</b>
            </span>
            <select
              required
              className={inputCls}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="" disabled>
                Select category
              </option>
              {[...new Set([...CATEGORIES, ...(initial ? [initial.category] : [])])].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Description</span>
            <input
              maxLength={5000}
              className={inputCls}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
        </fieldset>
        <footer className="shrink-0 border-t p-5 flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-[#03a9f4] px-6 py-3 text-white font-semibold hover:bg-sky-600 disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
