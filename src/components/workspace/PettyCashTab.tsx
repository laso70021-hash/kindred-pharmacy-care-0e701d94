import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { hasPermission } from "@/lib/access";
import { WorkspaceService, type PettyCashEntry } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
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

export function PettyCashTab({ ws, readOnly = false }: { ws: Workspace; readOnly?: boolean }) {
  const scope = useInventoryScope(ws, true, false),
    qc = useQueryClient();
  const [from, setFrom] = useState(() => toDayKey(new Date()).slice(0, 8) + "01"),
    [to, setTo] = useState(() => toDayKey(new Date()));
  const [offset, setOffset] = useState(0),
    [editing, setEditing] = useState<PettyCashEntry | null | undefined>(),
    [preview, setPreview] = useState<PettyCashEntry | null>(null);
  const allowed =
    hasPermission(ws, "reports.finance", scope.branch || null) &&
    hasPermission(ws, "finance.reconcile", scope.branch || null);
  const editable = !readOnly && hasPermission(ws, "finance.reconcile", scope.branch || null, true),
    valid = !from || !to || from <= to;
  const query = useQuery({
    queryKey: scope.key("petty-cash", `${scope.branch}:${from}:${to}:${offset}`),
    queryFn: () =>
      WorkspaceService.pettyCash(ws.id, scope.branch, from || null, to || null, offset),
    enabled: scope.ready && !!scope.branch && allowed && valid,
  });
  const data = query.data;
  return (
    <div className="space-y-5">
      <SectionHeader
        title="Petty cash"
        subtitle="Track cash received and cash paid out for the selected branch. This fund is separate from POS till sales and the expenses register."
        action={
          editable && (
            <button
              className={primaryBtn}
              disabled={!scope.branch || !allowed}
              onClick={() => setEditing(null)}
            >
              <Plus className="h-4 w-4" />
              Add cash entry
            </button>
          )
        }
      />
      <div className="flex flex-wrap items-end gap-3">
        <InventoryBranchSelect
          branches={scope.branches}
          value={scope.branch}
          onChange={(id) => {
            scope.setBranch(id);
            setOffset(0);
          }}
          allowAll={false}
          className={`${inputCls} sm:max-w-xs`}
        />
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
      </div>
      {!valid ? (
        <p role="alert">Choose a valid date range.</p>
      ) : !allowed ? (
        <p role="alert">Finance and reconciliation access are required for this branch.</p>
      ) : query.error ? (
        <p role="alert">{errorText(query.error)}</p>
      ) : !scope.branch ? (
        <Empty>Choose an assigned branch first.</Empty>
      ) : query.isPending ? (
        <Empty>Loading petty cash…</Empty>
      ) : (
        data && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                ["Opening balance", data.opening],
                ["Cash received", data.received],
                ["Cash paid out", data.paid_out],
                ["Closing balance", data.opening + data.received - data.paid_out],
              ].map(([label, value]) => (
                <div className={`${cardCls} p-4`} key={label}>
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="text-lg font-black">TZS {formatNumber(Number(value))}</p>
                </div>
              ))}
            </div>
            <div className={`${cardCls} overflow-auto`}>
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="p-3">Date</th>
                    <th>Direction</th>
                    <th>Description</th>
                    <th>Reference</th>
                    <th>Amount</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.entries.map((e) => (
                    <tr key={e.id} className="border-b border-slate-100">
                      <td className="p-3">{formatDateDeterministic(e.entry_date)}</td>
                      <td>{e.kind === "received" ? "Received" : "Paid out"}</td>
                      <td>{e.description}</td>
                      <td>{e.reference || "—"}</td>
                      <td className="font-bold">TZS {formatNumber(e.amount)}</td>
                      <td>
                        <button className={ghostBtn} onClick={() => setPreview(e)}>
                          <Eye className="h-3 w-3" />
                          Preview
                        </button>
                        {editable && (
                          <button className={ghostBtn} onClick={() => setEditing(e)}>
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!data.entries.length && <Empty>No petty cash entries in these dates.</Empty>}
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                className={ghostBtn}
                disabled={!offset}
                onClick={() => setOffset((v) => Math.max(0, v - 50))}
              >
                Previous
              </button>
              <span>{data.total} entries</span>
              <button
                className={ghostBtn}
                disabled={offset + 50 >= data.total}
                onClick={() => setOffset((v) => v + 50)}
              >
                Next
              </button>
            </div>
          </>
        )
      )}
      {editing !== undefined && (
        <CashEntryForm
          key={`${scope.branch}:${editing?.id ?? "new"}`}
          ws={ws}
          branch={scope.branch}
          initial={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            void qc.invalidateQueries({ queryKey: ["ws", ws.id, "petty-cash"] });
          }}
        />
      )}
      {preview && (
        <Modal title="Petty cash preview" onClose={() => setPreview(null)} contained>
          <div className="overflow-auto p-5 space-y-3 text-sm">
            <p>
              {formatDateDeterministic(preview.entry_date)} ·{" "}
              {preview.kind === "received" ? "Cash received" : "Cash paid out"}
            </p>
            <p className="text-xl font-black">TZS {formatNumber(preview.amount)}</p>
            <p>{preview.description}</p>
            <p>Reference: {preview.reference || "—"}</p>
            <h4 className="font-bold">Edit history</h4>
            {preview.history.map((e, i) => (
              <div key={i} className="border-t pt-2">
                <p>
                  {formatDateDeterministic(e.at)} · {e.previous ? "Updated" : "Created"}
                </p>
                <p>
                  {e.updated.kind === "received" ? "Received" : "Paid out"} · TZS{" "}
                  {formatNumber(Number(e.updated.amount))} ·{" "}
                  {formatDateDeterministic(e.updated.entry_date)}
                </p>
                <p>{e.updated.description}</p>
                {e.updated.reference && <p>Reference: {e.updated.reference}</p>}
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function CashEntryForm({
  ws,
  branch,
  initial,
  onClose,
  onSaved,
}: {
  ws: Workspace;
  branch: string;
  initial: PettyCashEntry | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState<"received" | "paid_out">(initial?.kind ?? "received"),
    [amount, setAmount] = useState(initial ? String(initial.amount) : ""),
    [date, setDate] = useState(initial?.entry_date ?? toDayKey(new Date())),
    [description, setDescription] = useState(initial?.description ?? ""),
    [reference, setReference] = useState(initial?.reference ?? ""),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState(false);
  const [attempt, setAttempt] = useState<{ request: string; payload: string } | null>(null);
  return (
    <Modal
      title={preview ? "Preview cash entry" : initial ? "Edit petty cash" : "Add petty cash"}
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
          const value = Number(amount);
          if (!Number.isFinite(value) || value <= 0 || !description.trim()) return;
          if (!preview) {
            setPreview(true);
            return;
          }
          const payload = {
              kind,
              amount: value,
              entry_date: date,
              description: description.trim(),
              reference: reference.trim(),
            },
            encoded = JSON.stringify(payload),
            request = attempt?.payload === encoded ? attempt.request : crypto.randomUUID();
          setAttempt({ request, payload: encoded });
          setBusy(true);
          try {
            await WorkspaceService.savePettyCash(ws.id, branch, initial, payload, request);
            toast.success("Petty cash saved");
            onSaved();
          } catch (e) {
            toast.error(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy || preview} className="overflow-auto p-5 space-y-3">
          <Field label="Direction">
            <select
              className={inputCls}
              value={kind}
              onChange={(e) => setKind(e.target.value as typeof kind)}
            >
              <option value="received">Cash received / fund top-up</option>
              <option value="paid_out">Cash paid out</option>
            </select>
          </Field>
          <Field label="Amount (TZS)">
            <input
              type="number"
              required
              min="0.01"
              max="999999999999"
              step="0.01"
              className={inputCls}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Date">
            <input
              type="date"
              required
              className={inputCls}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <Field label="Description">
            <textarea
              required
              maxLength={2000}
              className={inputCls}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <Field label="Reference">
            <input
              maxLength={200}
              className={inputCls}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
        </fieldset>
        <footer className="shrink-0 flex justify-end gap-2 border-t p-4">
          {preview && (
            <button
              type="button"
              disabled={busy}
              className={ghostBtn}
              onClick={() => setPreview(false)}
            >
              Edit
            </button>
          )}
          <button disabled={busy} className={primaryBtn}>
            {busy ? "Saving…" : preview ? "Save entry" : "Preview"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
