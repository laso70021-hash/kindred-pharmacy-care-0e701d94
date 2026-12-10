import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2, Check, X, FileText, Eye } from "lucide-react";
import type { Workspace } from "@/lib/pharmacy-types";
import { PrescriptionService, type Prescription, type RxItem } from "@/lib/pharmacy-service";
import { isReadOnly } from "@/lib/workspace";
import { formatNumber, formatDateDeterministic } from "@/lib/utils";
import {
  Modal,
  Field,
  Empty,
  SectionHeader,
  inputCls,
  primaryBtn,
  ghostBtn,
  cardCls,
  errorText,
} from "./ws-ui";
import { PrescriptionAssistant } from "./PrescriptionAssistant";
import { PlanFeatureGate } from "./PlanFeatureGate";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { hasPermission } from "@/lib/access";
import { CovloDocumentReview } from "./CovloDocumentReview";

const STATUS = {
  pending: "bg-amber-50 text-amber-700",
  dispensed: "bg-emerald-50 text-emerald-700",
  rejected: "bg-rose-50 text-rose-700",
} as const;
const LABEL = { pending: "Waiting", dispensed: "Dispensed", rejected: "Rejected" } as const;

export function DispenserTab({
  ws,
  userId,
  initialItems = null,
  onClearInitial,
}: {
  ws: Workspace;
  userId: string;
  initialItems?: RxItem[] | null;
  onClearInitial?: () => void;
}) {
  const pid = ws.id;
  const qc = useQueryClient();
  const { products, branches, branch, key, queryIds, ready } = useInventoryScope(ws);
  const {
    data: list = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: key("rx", branch),
    queryFn: () => PrescriptionService.list(pid, queryIds),
    enabled: ready,
  });
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [adding, setAdding] = useState(!!initialItems?.length);
  const [documentReview, setDocumentReview] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [method, setMethod] = useState<Record<string, string>>({});
  const readOnly = isReadOnly(ws.status, ws.role);
  const canDispense = ws.access
    ? hasPermission(ws, "prescriptions.dispense", branch || null, true)
    : ["owner", "admin", "manager", "pharmacist"].includes(ws.role);
  const price = new Map(products.map((p) => [p.id, p.selling_price]));
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  const shown = list
    .filter(
      (r) =>
        (filter === "all" || r.status === "pending") &&
        `${r.patient_name} ${r.patient_phone ?? ""} ${r.prescriber ?? ""} ${r.items.map((i) => i.name).join(" ")}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const currentPage = Math.min(page, Math.max(0, Math.ceil(shown.length / 10) - 1));
  const previewRx = list.find((rx) => rx.id === preview);

  const act = async (rx: Prescription, d: "dispense" | "reject") => {
    setBusy(rx.id);
    try {
      await PrescriptionService.review(rx.id, d, method[rx.id] || "cash", "");
      toast.success(
        d === "dispense" ? "Dispensed and recorded as a sale" : "Prescription rejected",
      );
      void qc.invalidateQueries({ queryKey: ["ws", pid] });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Prescription queue"
        subtitle="Log prescriptions as patients arrive; a pharmacist checks and dispenses — stock and sales update automatically."
        action={
          <div className="flex flex-wrap gap-2">
            {hasPermission(ws, "prescriptions.create", branch || null, true) && (
              <button
                className={ghostBtn}
                disabled={readOnly || !branch}
                onClick={() => setDocumentReview(true)}
              >
                <FileText className="size-4" />
                Extract prescription
              </button>
            )}
            <button
              className={ghostBtn}
              onClick={() => {
                setFilter(filter === "pending" ? "all" : "pending");
                setPage(0);
              }}
            >
              {filter === "pending" ? "Show all" : "Waiting only"}
            </button>
            <button
              className={primaryBtn}
              disabled={
                readOnly || !branch || !hasPermission(ws, "prescriptions.create", branch, true)
              }
              onClick={() => setAdding(true)}
            >
              <Plus className="w-3.5 h-3.5" /> New prescription
            </button>
          </div>
        }
      />
      <div className="flex flex-wrap items-end gap-3">
        <label className="block flex-1 min-w-0 text-sm font-semibold">
          Search prescriptions
          <input
            type="search"
            className={`${inputCls} mt-1`}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Patient, phone, prescriber or medicine"
          />
        </label>
        <p className="text-xs text-slate-500">
          {list.filter((rx) => rx.status === "pending").length} waiting |{" "}
          {list.filter((rx) => rx.status === "dispensed").length} dispensed
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {errorText(error)}
        </p>
      ) : isLoading ? (
        <Empty>Loading prescriptions|</Empty>
      ) : (
        <div className={`${cardCls} overflow-x-auto`}>
          {!shown.length ? (
            <Empty>No prescriptions match this view.</Empty>
          ) : (
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  {[
                    "Patient",
                    "Prescriber",
                    "Branch",
                    "Received",
                    "Medicines",
                    "Status",
                    "Actions",
                  ].map((title) => (
                    <th key={title} scope="col" className="p-3">
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.slice(currentPage * 10, (currentPage + 1) * 10).map((rx) => (
                  <tr key={rx.id}>
                    <td className="p-3">
                      <div className="font-bold">{rx.patient_name}</div>
                      <div className="text-xs text-slate-500">{rx.patient_phone}</div>
                    </td>
                    <td className="p-3">{rx.prescriber || "Not recorded"}</td>
                    <td className="p-3">{rx.branch_id ? branchName.get(rx.branch_id) : "Not recorded"}</td>
                    <td className="p-3 whitespace-nowrap">
                      {formatDateDeterministic(rx.created_at)}
                    </td>
                    <td className="p-3">{rx.items.length}</td>
                    <td className="p-3">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full ${STATUS[rx.status]}`}
                      >
                        {LABEL[rx.status]}
                      </span>
                    </td>
                    <td className="p-3">
                      <button
                        className={ghostBtn}
                        onClick={() => setPreview(rx.id)}
                        aria-label={`Preview prescription for ${rx.patient_name}`}
                      >
                        <Eye className="size-4" />
                        Preview / review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <nav
            aria-label="Prescription pages"
            className="flex flex-wrap justify-between items-center gap-2 border-t p-3 text-xs"
          >
            <span>
              {shown.length} prescriptions | Page {currentPage + 1} of{" "}
              {Math.max(1, Math.ceil(shown.length / 10))}
            </span>
            <div className="flex gap-2">
              <button
                className={ghostBtn}
                disabled={!currentPage}
                onClick={() => setPage(currentPage - 1)}
              >
                Previous
              </button>
              <button
                className={ghostBtn}
                disabled={(currentPage + 1) * 10 >= shown.length}
                onClick={() => setPage(currentPage + 1)}
              >
                Next
              </button>
            </div>
          </nav>
        </div>
      )}
      {previewRx && (
        <Modal
          title="Prescription review"
          contained
          onClose={() => {
            if (!busy) setPreview(null);
          }}
        >
          <div className="min-h-0 overflow-auto p-4">
            {(() => {
              const rx = previewRx;
              const total = rx.items.reduce(
                (a, i) => a + (price.get(i.product_id) || 0) * i.quantity,
                0,
              );
              return (
                <div key={rx.id} className={`${cardCls} p-4 space-y-3`}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <div className="font-black text-sm flex items-center gap-2">
                        <FileText className="w-4 h-4 text-blue-600" />
                        {rx.patient_name}
                        {rx.patient_phone && (
                          <span className="text-xs font-semibold text-slate-500">
                            · {rx.patient_phone}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatDateDeterministic(rx.created_at)} ·{" "}
                        {rx.branch_id ? branchName.get(rx.branch_id) : "—"}
                        {rx.prescriber && ` · Dr. ${rx.prescriber}`}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 h-fit rounded-full ${STATUS[rx.status]}`}
                    >
                      {LABEL[rx.status]}
                    </span>
                  </div>
                  <ul className="text-xs divide-y divide-slate-100">
                    {rx.items.map((i, k) => (
                      <li key={k} className="py-1.5 flex justify-between gap-2">
                        <span>
                          <b>
                            {i.quantity} × {i.name}
                          </b>
                          {i.instructions && (
                            <span className="text-slate-500"> — {i.instructions}</span>
                          )}
                        </span>
                        <span>{formatNumber((price.get(i.product_id) || 0) * i.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                  {rx.notes && <p className="text-xs text-slate-600">Notes: {rx.notes}</p>}
                  {rx.status === "pending" && canDispense && (
                    <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                      <span className="text-sm font-black">TZS {formatNumber(total)}</span>
                      <select
                        aria-label="Payment"
                        className={`${inputCls} sm:w-40`}
                        value={method[rx.id] || "cash"}
                        onChange={(e) => setMethod({ ...method, [rx.id]: e.target.value })}
                      >
                        <option value="cash">Cash</option>
                        <option value="mpesa">M-Pesa</option>
                        <option value="tigopesa">Tigo Pesa</option>
                        <option value="airtel">Airtel</option>
                        <option value="card">Card</option>
                      </select>
                      <button
                        className={primaryBtn}
                        disabled={busy === rx.id || readOnly}
                        onClick={() => act(rx, "dispense")}
                      >
                        <Check className="w-3.5 h-3.5" /> Dispense & charge
                      </button>
                      <button
                        className={ghostBtn}
                        disabled={busy === rx.id || readOnly}
                        onClick={() => act(rx, "reject")}
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
          <footer className="shrink-0 border-t p-4 flex justify-end">
            <button className={ghostBtn} disabled={!!busy} onClick={() => setPreview(null)}>
              Close preview
            </button>
          </footer>
        </Modal>
      )}
      {documentReview && (
        <CovloDocumentReview
          key={`${ws.id}:${branch}`}
          ws={{ ...ws, active_branch_id: branch || null }}
          initialKind="prescription"
          onClose={() => setDocumentReview(false)}
        />
      )}
      {adding && (
        <NewRx
          ws={ws}
          pharmacyId={pid}
          products={products.filter((p) => p.is_active)}
          branches={branches.filter((b) => b.is_active)}
          initialItems={initialItems}
          initialBranch={ws.active_branch_id ?? ""}
          onClose={() => {
            setAdding(false);
            onClearInitial?.();
          }}
          onSave={async (input) => {
            await PrescriptionService.add(pid, userId, input);
            toast.success("Added to the queue");
            setAdding(false);
            onClearInitial?.();
            void qc.invalidateQueries({ queryKey: ["ws", pid, "rx"] });
          }}
        />
      )}
    </div>
  );
}

function NewRx({
  ws,
  pharmacyId,
  products,
  branches,
  onClose,
  onSave,
  initialItems,
  initialBranch,
}: {
  ws: Workspace;
  pharmacyId: string;
  initialItems: RxItem[] | null;
  initialBranch: string;
  products: { id: string; name: string; strength: string; is_prescription_required: boolean }[];
  branches: { id: string; name: string; is_main: boolean }[];
  onClose: () => void;
  onSave: (i: {
    branch_id: string;
    patient_name: string;
    patient_phone: string;
    prescriber: string;
    notes: string;
    items: RxItem[];
  }) => Promise<void>;
}) {
  const [f, setF] = useState({
    branch_id: initialBranch || branches.find((b) => b.is_main)?.id || branches[0]?.id || "",
    patient_name: "",
    patient_phone: "",
    prescriber: "",
    notes: "",
  });
  const [items, setItems] = useState<RxItem[]>(
    initialItems?.length
      ? initialItems
      : [{ product_id: "", name: "", quantity: 1, instructions: "" }],
  );
  const [busy, setBusy] = useState(false);
  const setItem = (k: number, patch: Partial<RxItem>) =>
    setItems(items.map((it, i) => (i === k ? { ...it, ...patch } : it)));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const valid = items.filter((i) => i.product_id && i.quantity > 0);
    if (!valid.length) {
      toast.error("Add at least one medicine");
      return;
    }
    setBusy(true);
    try {
      await onSave({ ...f, items: valid });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="New prescription"
      onClose={() => {
        if (!busy) onClose();
      }}
      contained
    >
      <form onSubmit={submit} className="min-h-0 flex flex-col overflow-hidden">
        <fieldset disabled={busy} className="min-h-0 min-w-0 flex-1 overflow-auto space-y-3 p-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Patient name">
              <input
                required
                className={inputCls}
                value={f.patient_name}
                onChange={(e) => setF({ ...f, patient_name: e.target.value })}
              />
            </Field>
            <Field label="Phone">
              <input
                className={inputCls}
                value={f.patient_phone}
                onChange={(e) => setF({ ...f, patient_phone: e.target.value })}
              />
            </Field>
            <Field label="Prescribing doctor">
              <input
                className={inputCls}
                value={f.prescriber}
                onChange={(e) => setF({ ...f, prescriber: e.target.value })}
              />
            </Field>
            <Field label="Branch">
              <select
                required
                className={inputCls}
                value={f.branch_id}
                onChange={(e) => setF({ ...f, branch_id: e.target.value })}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <PlanFeatureGate ws={ws} feature="prescription">
            <PrescriptionAssistant
              pharmacyId={pharmacyId}
              branchId={f.branch_id}
              onApply={(approved) => setItems([...items.filter((i) => i.product_id), ...approved])}
            />
          </PlanFeatureGate>
          <div className="space-y-2">
            {items.map((it, k) => (
              <div
                key={k}
                className="grid grid-cols-[minmax(0,1fr)_70px_auto] sm:grid-cols-[minmax(0,1fr)_70px_minmax(0,1fr)_auto] gap-2 items-center"
              >
                <select
                  aria-label="Medicine"
                  className={inputCls}
                  value={it.product_id}
                  onChange={(e) => {
                    const p = products.find((x) => x.id === e.target.value);
                    setItem(k, {
                      product_id: e.target.value,
                      name: p ? `${p.name} ${p.strength}`.trim() : "",
                    });
                  }}
                >
                  <option value="">Medicine…</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.strength}
                      {p.is_prescription_required ? " (Rx)" : ""}
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Quantity"
                  type="number"
                  min={1}
                  className={inputCls}
                  value={it.quantity}
                  onChange={(e) => setItem(k, { quantity: Number(e.target.value) })}
                />
                <input
                  aria-label="Dosage"
                  className={`${inputCls} col-span-2 sm:col-span-1 row-start-2 sm:row-start-auto`}
                  placeholder="e.g. 1 tab 3× daily, 5 days"
                  value={it.instructions}
                  onChange={(e) => setItem(k, { instructions: e.target.value })}
                />
                <button
                  type="button"
                  aria-label="Remove"
                  onClick={() => setItems(items.filter((_, i) => i !== k))}
                >
                  <Trash2 className="w-4 h-4 text-slate-400" />
                </button>
              </div>
            ))}
            <button
              type="button"
              className={ghostBtn}
              onClick={() =>
                setItems([...items, { product_id: "", name: "", quantity: 1, instructions: "" }])
              }
            >
              <Plus className="w-3.5 h-3.5" /> Add medicine
            </button>
          </div>
          <Field label="Notes (allergies, diagnosis…)">
            <textarea
              className={inputCls}
              rows={2}
              value={f.notes}
              onChange={(e) => setF({ ...f, notes: e.target.value })}
            />
          </Field>
        </fieldset>
        <footer className="relative z-10 shrink-0 border-t bg-white p-4">
          <button className={`${primaryBtn} w-full justify-center`} disabled={busy}>
            {busy ? "Saving…" : "Add to queue"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
