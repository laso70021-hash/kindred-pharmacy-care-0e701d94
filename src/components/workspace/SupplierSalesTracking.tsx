import { supplierInvoiceBalance } from "@/lib/supplier-sales";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { isNetworkFailure } from "@/lib/offline-sync";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SupplierSalesService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import {
  supplierPaymentMethods,
  supplierPaymentStatus,
  type SupplierSale,
} from "@/lib/supplier-sales";
import { hasPermission } from "@/lib/access";
import {
  isInRange,
  presetRange,
  toDayKey,
  type DateRange,
  type DatePreset,
} from "@/lib/date-range";
import { formatNumber } from "@/lib/utils";
import { DocView } from "./DocumentsTab";
import { SupplierPaymentReceipt } from "./SupplierPaymentReceipt";
import { Field, Modal, cardCls, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

export function SupplierSalesTracking({
  ws,
  customerId,
  creditOnly = false,
  payments = false,
  onReturn,
}: {
  ws: Workspace;
  customerId?: string;
  creditOnly?: boolean;
  payments?: boolean;
  onReturn?:((source:import("@/lib/sales-returns").ReturnSourceLink)=>void)|undefined;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [customer, setCustomer] = useState("");
  const [status, setStatus] = useState("All");
  const [overdue, setOverdue] = useState(false);
  const [range, setRange] = useState<DateRange>(() => presetRange("all"));
  const [datePreset, setDatePreset] = useState("all");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [sort, setSort] = useState("newest");
  const [descending, setDescending] = useState(true);
  const [view, setView] = useState<SupplierSale>();
  const [pay, setPay] = useState<SupplierSale>();
  const [receipt, setReceipt] = useState<string>();
  const [busy, setBusy] = useState(false);
  const query = useQuery({
    queryKey: ["supplier-sales", ws.id, ws.active_branch_id ?? null, ws.role, ws.access?.revision],
    queryFn: () => SupplierSalesService.sales(ws.id, ws.active_branch_id ?? null),
    refetchInterval: 15000,
  });
  const rows = (query.data ?? [])
    .filter(
      (s) =>
        (!customerId || s.customer_id === customerId) &&
        (!customer || s.customer_id === customer) &&
        (!creditOnly || s.kind === "credit") &&
        (!payments ||
          (s.accepted &&
            supplierInvoiceBalance(s) > 0 &&
            !["cancelled", "rejected"].includes(s.status))) &&
        (status === "All" || supplierPaymentStatus(s) === status) &&
        (!overdue ||
          (s.accepted &&
            s.due_date < toDayKey(new Date()) &&
            supplierInvoiceBalance(s) > 0 &&
            !["cancelled", "rejected"].includes(s.status))) &&
        isInRange(s.created_at, range) &&
        `${s.invoice.doc_number} ${s.customer_name} ${s.order_number}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) => {
      const comparison =
        sort === "customer"
          ? a.customer_name.localeCompare(b.customer_name)
          : sort === "due"
            ? a.due_date.localeCompare(b.due_date)
            : sort === "invoice"
              ? a.invoice.doc_number.localeCompare(b.invoice.doc_number)
              : sort === "total"
                ? a.invoice.total - b.invoice.total
                : sort === "paid"
                  ? a.paid - b.paid
                  : sort === "balance"
                    ? supplierInvoiceBalance(a) - (supplierInvoiceBalance(b))
                    : sort === "status"
                      ? supplierPaymentStatus(a).localeCompare(supplierPaymentStatus(b))
                      : a.created_at.localeCompare(b.created_at);
      return descending ? -comparison : comparison;
    });
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1));
  const shown = rows.slice(currentPage * size, (currentPage + 1) * size);
  const chooseDate = (value: string) => {
    setDatePreset(value);
    setPage(0);
    if (value === "yesterday") {
      const date = new Date();
      date.setDate(date.getDate() - 1);
      setRange({ preset: "custom", from: toDayKey(date), to: toDayKey(date) });
    } else if (value === "lastMonth") {
      const now = new Date();
      setRange({
        preset: "custom",
        from: toDayKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: toDayKey(new Date(now.getFullYear(), now.getMonth(), 0)),
      });
    } else setRange(presetRange(value as DatePreset));
  };
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["supplier-sales", ws.id] }),
      qc.invalidateQueries({ queryKey: ["supplier-customers", ws.id] }),
      qc.invalidateQueries({ queryKey: ["wholesale"] }),
      qc.invalidateQueries({ queryKey: ["ws", ws.id] }),
    ]);
  };
  const handover = async (s: SupplierSale) => {
    if (
      !window.confirm(
        "Confirm these products were physically checked, packed and handed to the customer? Stock will be deducted.",
      )
    )
      return;
    setBusy(true);
    try {
      await SupplierSalesService.counterHandover(s.order_id);
      await refresh();
      toast.success("Counter handover recorded");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const canPay =
    hasPermission(ws, "finance.reconcile", ws.active_branch_id ?? null, true) &&
    hasPermission(ws, "sales.payments", ws.active_branch_id ?? null, true);
  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Field label="Search invoices">
          <input
            className={inputCls}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Invoice number or customer"
          />
        </Field>
        {!customerId && (
          <Field label="Customer">
            <select
              className={inputCls}
              value={customer}
              onChange={(e) => {
                setCustomer(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All authorized customers</option>
              {[
                ...new Map(
                  (query.data ?? []).map((s) => [s.customer_id, s.customer_name]),
                ).entries(),
              ].map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Payment status">
          <select
            className={inputCls}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            {["All", "Not Paid", "Partial Paid", "Full Paid"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Date range">
          <select
            className={inputCls}
            value={datePreset}
            onChange={(e) => chooseDate(e.target.value)}
          >
            {[
              ["all", "All time"],
              ["today", "Today"],
              ["yesterday", "Yesterday"],
              ["last7", "Last 7 days"],
              ["last30", "Last 30 days"],
              ["thisMonth", "This month"],
              ["lastMonth", "Last month"],
              ["thisYear", "This year"],
              ["custom", "Custom range"],
            ].map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {datePreset === "custom" && (
          <>
            <Field label="From">
              <input
                type="date"
                className={inputCls}
                value={range.from ?? ""}
                onChange={(e) => setRange((r) => ({ ...r, from: e.target.value || null }))}
              />
            </Field>
            <Field label="To">
              <input
                type="date"
                className={inputCls}
                value={range.to ?? ""}
                onChange={(e) => setRange((r) => ({ ...r, to: e.target.value || null }))}
              />
            </Field>
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-3 items-center text-sm">
        <label className="flex gap-2">
          <input
            type="checkbox"
            checked={overdue}
            onChange={(e) => {
              setOverdue(e.target.checked);
              setPage(0);
            }}
          />
          Overdue only
        </label>
        <label>
          Sort{" "}
          <select
            className={inputCls}
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setDescending(e.target.value === "newest");
            }}
          >
            <option value="newest">Newest first</option>
            <option value="customer">Customer name</option>
            <option value="due">Due date</option>
            <option value="invoice">Invoice number</option>
            <option value="total">Total</option>
            <option value="paid">Paid</option>
            <option value="balance">Balance</option>
            <option value="status">Payment status</option>
          </select>
        </label>
        <label>
          Show entries{" "}
          <select
            className={inputCls}
            value={size}
            onChange={(e) => {
              setSize(Number(e.target.value));
              setPage(0);
            }}
          >
            {[10, 25, 50, 100].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      {query.isError ? (
        <p role="alert">
          {errorText(query.error)}{" "}
          <button className={ghostBtn} onClick={() => void query.refetch()}>
            Reload invoices
          </button>
        </p>
      ) : query.isPending ? (
        <p role="status">Loading invoices…</p>
      ) : (
        <div className={`${cardCls} overflow-auto`}>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                {(
                  [
                    ["Invoice #", "invoice"],
                    ["Customer", "customer"],
                    ["Sales date", "newest"],
                    ["Due date", "due"],
                    ["Total", "total"],
                    ["Paid", "paid"],
                    ["Balance", "balance"],
                    ["Status", "status"],
                  ] as const
                ).map(([label, key]) => (
                  <th
                    className="p-3 whitespace-nowrap"
                    key={key}
                    aria-sort={sort === key ? (descending ? "descending" : "ascending") : "none"}
                  >
                    <button
                      onClick={() => {
                        if (sort === key) setDescending((v) => !v);
                        else {
                          setSort(key);
                          setDescending(key === "newest");
                        }
                      }}
                    >
                      {label}
                      {sort === key ? (descending ? " ↓" : " ↑") : ""}
                    </button>
                  </th>
                ))}
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const balance = supplierInvoiceBalance(s);
                return (
                  <tr key={s.order_id} className="border-t">
                    <td className="p-3 font-bold">{s.invoice.doc_number}{onReturn&&["delivered","completed"].includes(s.status)&&<button className={`${ghostBtn} mt-1`} onClick={()=>onReturn({channel:"wholesale",id:s.order_id})}>Sale / returns</button>}</td>
                    <td className="p-3">{s.customer_name}</td>
                    <td className="p-3 whitespace-nowrap">
                      {new Date(s.created_at).toLocaleDateString("en-GB")}
                    </td>
                    <td className="p-3 whitespace-nowrap">{s.due_date}</td>
                    <td className="p-3">{formatNumber(s.invoice.total)}</td>
                    <td className="p-3">{formatNumber(s.paid)}</td>
                    <td className="p-3">{formatNumber(balance)}</td>
                    <td className="p-3 text-xs">
                      {s.credited&&supplierInvoiceBalance(s)===0?"Settled with credit":supplierPaymentStatus(s)}
                      {!!s.credited&&<p>Credit TZS {formatNumber(s.credited)}</p>}
                      <p>{!s.accepted ? "Awaiting pharmacy approval" : s.status}</p>
                      {s.accepted &&
                        balance > 0 &&
                        s.due_date < toDayKey(new Date()) &&
                        !["cancelled", "rejected"].includes(s.status) && (
                          <b className="text-red-700">Overdue</b>
                        )}
                      {["cancelled", "rejected"].includes(s.status) && s.paid > 0 && (
                        <b className="text-amber-800">Refund review required</b>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        <button className={ghostBtn} onClick={() => setView(s)}>
                          View / print invoice
                        </button>
                        <details>
                          <summary className="text-xs font-bold cursor-pointer">
                            Payment history ({s.payments.length})
                          </summary>
                          <ul className="space-y-2 mt-2 text-xs">
                            {s.payments.map((p, i) => (
                              <li key={p.id ?? i}>
                                TZS {formatNumber(p.amount)} · {p.method} ·{" "}
                                {new Date(p.paid_at).toLocaleDateString("en-GB")}
                                {p.id && (
                                  <button className={ghostBtn} onClick={() => setReceipt(p.id)}>
                                    Print payment receipt
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        </details>
                        {canPay &&
                          balance > 0 &&
                          s.accepted &&
                          !["cancelled", "rejected"].includes(s.status) && (
                            <button className={primaryBtn} onClick={() => setPay(s)}>
                              Record payment
                            </button>
                          )}
                        {s.counter && ["confirmed", "preparing"].includes(s.status) && (
                          <button
                            className={ghostBtn}
                            disabled={busy}
                            onClick={() => void handover(s)}
                          >
                            Confirm counter handover
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <p className="p-6">No invoices match these filters.</p>}
        </div>
      )}
      <div className="flex justify-between text-xs items-center">
        <span>
          {rows.length} invoices · page {currentPage + 1} of{" "}
          {Math.max(1, Math.ceil(rows.length / size))}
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
            disabled={(currentPage + 1) * size >= rows.length}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </button>
        </div>
      </div>
      {view && (
        <DocView
          ws={ws}
          doc={{
            ...view.invoice,
            payment_info: `${view.invoice.payment_info ?? ""} · Paid TZS ${formatNumber(view.paid)} · Balance TZS ${formatNumber(supplierInvoiceBalance(view))}`,
          }}
          onClose={() => setView(undefined)}
        />
      )}
      {receipt && (
        <SupplierPaymentReceipt paymentId={receipt} onClose={() => setReceipt(undefined)} />
      )}
      {pay && (
        <SupplierInvoicePaymentForm
          ws={ws}
          sale={pay}
          onClose={() => setPay(undefined)}
          onSaved={() => {
            setPay(undefined);
            void refresh();
          }}
        />
      )}
    </div>
  );
}

function SupplierInvoicePaymentForm({
  sale,
  onClose,
  onSaved,
}: {
  ws: Workspace;
  sale: SupplierSale;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const [amount, setAmount] = useState(supplierInvoiceBalance(sale)),
    [method, setMethod] = useState("cash"),
    [reference, setReference] = useState("");
  const [date, setDate] = useState(() => {
      const d = new Date();
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      return d.toISOString().slice(0, 16);
    }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{
    key: string;
    amount: number;
    method: string;
    reference: string;
    paidAt: string;
  }>();
  const storageKey = `afyadawa-invoice-payment:${user?.id ?? ""}:${sale.order_id}`;
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.key && saved.paidAt) {
          setPending(saved);
          setAmount(saved.amount);
          setMethod(saved.method);
          setReference(saved.reference);
          const d = new Date(saved.paidAt);
          d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
          setDate(d.toISOString().slice(0, 16));
          setError(
            "A previous payment needs confirmation. Retry to recover the same payment safely.",
          );
        }
      }
    } catch {
      setError(
        "Review payment history before submitting; the previous attempt could not be restored.",
      );
    }
  }, [storageKey]);
  const submit = async () => {
    const actual = pending ?? {
      key: crypto.randomUUID(),
      amount,
      method,
      reference,
      paidAt: new Date(date).toISOString(),
    };
    setBusy(true);
    setError("");
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(actual));
      await SupplierSalesService.payment(
        sale.order_id,
        actual.amount,
        actual.method,
        actual.reference,
        actual.paidAt,
        actual.key,
      );
      sessionStorage.removeItem(storageKey);
      setPending(undefined);
      toast.success("Payment recorded");
      onSaved();
    } catch (e) {
      const uncertain =
        isNetworkFailure(e) || /timed out|timeout|abort|confirmation.*pending/i.test(errorText(e));
      setPending(uncertain ? actual : undefined);
      if (!uncertain) sessionStorage.removeItem(storageKey);
      setError(errorText(e) + (uncertain ? " Retry to confirm the same payment." : ""));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Record invoice payment"
      contained
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="flex flex-col min-h-0"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={busy || !!pending} className="overflow-auto p-5 space-y-4">
          <p className="font-bold">
            {sale.customer_name} · {sale.invoice.doc_number}
          </p>
          <p>Outstanding TZS {formatNumber(supplierInvoiceBalance(sale))}</p>
          <Field label="Amount paid (TZS)">
            <input
              className={inputCls}
              required
              type="number"
              min="0.01"
              max={supplierInvoiceBalance(sale)}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
            />
          </Field>
          <Field label="Payment method">
            <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>
              {supplierPaymentMethods.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Transaction reference">
            <input
              className={inputCls}
              required={method !== "cash"}
              maxLength={200}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
          <Field label="Payment date">
            <input
              className={inputCls}
              required
              type="datetime-local"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
        </fieldset>
        {error && (
          <p role="alert" className="px-5 text-red-700 max-h-24 overflow-auto text-sm">
            {error}
          </p>
        )}
        <div className="border-t p-4 flex justify-end gap-2 shrink-0">
          <button type="button" className={ghostBtn} disabled={busy} onClick={onClose}>
            Close
          </button>
          <button className={primaryBtn} disabled={busy}>
            {busy ? "Recording…" : pending ? "Retry / confirm previous payment" : "Confirm payment"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
