import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { SalesReturnsService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import {
  remainingReturnQuantity,
  type ReturnSource,
  type ReturnItem,
  type ReturnSourceLink,
  type SalesReturn,
} from "@/lib/sales-returns";
import { formatNumber } from "@/lib/utils";
import { hasPermission } from "@/lib/access";
import { Modal, Field, Empty, errorText, inputCls, primaryBtn, ghostBtn } from "./ws-ui";
import "./business-dashboard.css";

const money = (n: number) => `TZS ${formatNumber(n)}`;
const day = (s: string) =>
  new Date(s).toLocaleDateString("en-GB", { timeZone: "Africa/Dar_es_Salaam" });
const statusName = (s: string) =>
  ({
    awaiting_customer: "Awaiting pharmacy confirmation",
    pending: "Pending approval",
    approved: "Approved",
    shipped: "Returning to supplier",
    received: "Received · credited",
    rejected: "Rejected",
    cancelled: "Withdrawn",
  })[s] ?? s;

/** Source identities are shared across sales, delivery notes and both sides of a return. */
export function SalesReturnsTab({
  ws,
  mode = "returns",
  initialSource,
  onOpenOrder,
  onSalesHistory,
  onDeliveryNotes,
  purchaseOnly=false,
}: {
  ws: Workspace;
  mode?: "returns" | "delivery-notes";
  initialSource?: ReturnSourceLink | undefined;
  onOpenOrder?: (id: string, side: "buyer" | "supplier") => void;
  onSalesHistory?: () => void;
  onDeliveryNotes?: () => void;
  purchaseOnly?:boolean;
}) {
  const scope = useInventoryScope(ws, false, false),
    qc = useQueryClient();
  const [selected, setSelected] = useState<ReturnSourceLink | undefined>(initialSource);
  const [section, setSection] = useState<"returns" | "approvals">("returns");
  const [search, setSearch] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [status, setStatus] = useState("actionable");
  const [size, setSize] = useState(10),
    [page, setPage] = useState(0);
  const [requestItem, setRequestItem] = useState<{ source: ReturnSource; item: ReturnItem }>();
  const [review, setReview] = useState<SalesReturn>();
  useEffect(
    () =>
      scope.registerBranchGuard?.(() => {
        if (!requestItem && !review) return true;
        toast.info("Close the return form before changing location.");
        return false;
      }),
    [scope.registerBranchGuard, requestItem, review],
  );
  const query = useQuery({
    queryKey: scope.key("sales-returns", scope.branch),
    queryFn: () => SalesReturnsService.snapshot(ws.id, scope.branch || null),
    enabled: scope.ready,
    retry: false,
    refetchInterval: 15000,
  });
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["ws", ws.id] });
    await Promise.all(
      ["supplier-sales", "supplier-customers", "supplier-sale-order", "wholesale", "docs"].map(
        (key) => qc.invalidateQueries({ queryKey: [key] }),
      ),
    );
    await query.refetch();
  };
  const sources = (query.data?.sources ?? []).filter(s=>!purchaseOnly||s.buyer_id===ws.id),
    returns = (query.data?.returns ?? []).filter(r=>!purchaseOnly||r.buyer_id===ws.id);
  const source = selected
    ? sources.find((s) => s.id === selected.id && s.channel === selected.channel)
    : undefined;
  const matches = (text: string, at: string) =>
    text.toLowerCase().includes(search.toLowerCase()) &&
    (!from || at.slice(0, 10) >= from) &&
    (!to || at.slice(0, 10) <= to);
  const shownReturns = returns.filter(
    (r) =>
      (!selected || (r.source_id === selected.id && r.channel === selected.channel)) &&
      (section !== "approvals" ||
        !status ||
        (status === "actionable"
          ? ["awaiting_customer", "pending"].includes(r.status)
          : r.status === status)) &&
      matches(
        `${r.number} ${r.source_number} ${r.product_name} ${r.customer} ${r.seller_name}`,
        r.created_at,
      ),
  );
  const notes = query.data?.delivery_notes ?? [];
  const deliveryRows = notes.filter((n) => matches(`${n.number} ${n.customer}`, n.at));
  const sourceRows = sources.filter((s) =>
    matches(`${s.number} ${s.customer} ${s.seller_name}`, s.at),
  );
  const rows =
    mode === "delivery-notes" && !selected
      ? deliveryRows
      : section === "approvals" || selected
        ? shownReturns
        : sourceRows;
  const pages = Math.max(1, Math.ceil(rows.length / size)),
    current = Math.min(page, pages - 1);
  const sliced = <T,>(items: T[]) => items.slice(current * size, (current + 1) * size);
  const back = () => {
    setSelected(undefined);
    setPage(0);
  };
  return (
    <div className="business-dashboard space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {selected ? (
          <button className={ghostBtn} onClick={back}>
            ‹ Back to {mode === "delivery-notes" ? "delivery notes" : "returns"}
          </button>
        ) : mode === "returns" ? (
          <>
            <button
              className={section === "returns" ? primaryBtn : ghostBtn}
              onClick={() => {
                setSection("returns");
                setPage(0);
              }}
            >
              Returns
            </button>
            <button
              className={section === "approvals" ? primaryBtn : ghostBtn}
              onClick={() => {
                setSection("approvals");
                setPage(0);
              }}
            >
              Approvals{" "}
              {returns.filter(
                (r) =>
                  (r.status === "pending" && r.can_review) ||
                  (r.status === "awaiting_customer" && r.buyer_id === ws.id),
              ).length || ""}
            </button>
          </>
        ) : null}
        {onDeliveryNotes && mode === "returns" && (
          <button className={ghostBtn} onClick={onDeliveryNotes}>
            Delivery notes
          </button>
        )}
        {onSalesHistory && (
          <button className={ghostBtn} onClick={onSalesHistory}>
            Sales history
          </button>
        )}
        <button className={`${ghostBtn} ml-auto`} onClick={() => void query.refetch()}>
          Refresh
        </button>
      </div>
      {scope.error || query.isError ? (
        <div className="bd-card" role="alert">
          {errorText(query.error ?? scope.error)}{" "}
          <button className={ghostBtn} onClick={() => void query.refetch()}>
            Try again
          </button>
        </div>
      ) : !scope.ready || query.isPending ? (
        <p role="status">Loading linked sales and returns…</p>
      ) : (
        <>
          {selected && !source && (
            <div className="bd-card" role="alert">
              This sale is not returnable in the selected location. Check the top location selector
              and that the original order has been received.
            </div>
          )}
          {source && (
            <section className="bd-card space-y-4">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h2 className="font-black">{source.number}</h2>
                  <p className="text-xs text-slate-500">
                    {source.customer} · {day(source.at)}
                    {source.buyer_id === ws.id ? ` · Supplier: ${source.seller_name}` : ""}
                  </p>
                </div>
                {source.channel === "wholesale" && onOpenOrder && (
                  <button
                    className={ghostBtn}
                    onClick={() =>
                      onOpenOrder(source.id, source.seller_id === ws.id ? "supplier" : "buyer")
                    }
                  >
                    View original order
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-5 text-sm">
                <span>
                  Original total <b>{money(source.total)}</b>
                </span>
                <span>
                  Return credits <b>{money(source.credited)}</b>
                </span>
                <span>
                  Outstanding{" "}
                  <b>{money(Math.max(0, source.total - source.paid - source.credited))}</b>
                </span>
              </div>
              {source.buyer_id && source.seller_id === ws.id && (
                <p className="text-xs text-slate-500">
                  You can start a return for this pharmacy. It confirms the products and quantities
                  before stock is set aside.
                </p>
              )}
              <div className="bd-table-scroll">
                <table className="bd-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Bought qty</th>
                      <th>Returned qty</th>
                      <th>Pending qty</th>
                      <th>Price</th>
                      <th>Amount</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {source.items.map((item) => {
                      const related = returns.filter(
                        (r) =>
                          r.source_id === source.id &&
                          r.channel === source.channel &&
                          r.item_id === item.id,
                      );
                      const canRequest =
                        remainingReturnQuantity(source, item, returns) > 0 &&
                        hasPermission(
                          ws,
                          source.buyer_id === ws.id ? "procurement.manage" : "sales.create",
                          scope.branch || null,
                          true,
                        );
                      return (
                        <tr key={item.id}>
                          <td>
                            <b>{item.name}</b>
                            <div className="text-xs text-slate-500">
                              {item.batches.map((b) => `${b.number} · Exp ${b.expiry}`).join(", ")}
                            </div>
                          </td>
                          <td>{item.quantity}</td>
                          <td>
                            {related
                              .filter((r) => r.status === "received")
                              .reduce((n, r) => n + r.quantity, 0)}
                          </td>
                          <td>
                            {related
                              .filter((r) =>
                                ["awaiting_customer", "pending", "approved", "shipped"].includes(
                                  r.status,
                                ),
                              )
                              .reduce((n, r) => n + r.quantity, 0)}
                          </td>
                          <td>{money(item.unit_price)}</td>
                          <td>{money(item.amount)}</td>
                          <td>
                            {canRequest ? (
                              <button
                                className={primaryBtn}
                                onClick={() => setRequestItem({ source, item })}
                              >
                                Return
                              </button>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <section className="bd-card space-y-3">
            {selected && <h3 className="font-bold">Return history</h3>}
            <div className="flex flex-wrap gap-3 items-end">
              {section === "approvals" && !selected && (
                <Field label="Status">
                  <select
                    className={inputCls}
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setPage(0);
                    }}
                  >
                    <option value="">All statuses</option>
                    <option value="actionable">Needs action</option>
                    {[
                      "awaiting_customer",
                      "pending",
                      "approved",
                      "shipped",
                      "received",
                      "rejected",
                      "cancelled",
                    ].map((s) => (
                      <option key={s} value={s}>
                        {statusName(s)}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="From">
                <input
                  type="date"
                  className={inputCls}
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setPage(0);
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
                    setPage(0);
                  }}
                />
              </Field>
              <Field label="Search">
                <input
                  type="search"
                  className={inputCls}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Receipt, customer or product"
                />
              </Field>
              <Field label="Show entries">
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
              </Field>
            </div>
            <div className="bd-table-scroll">
              <table className="bd-table">
                {mode === "delivery-notes" && !selected ? (
                  <>
                    <thead>
                      <tr>
                        <th>Receipt / note</th>
                        <th>Customer</th>
                        <th>Date</th>
                        <th>Created by</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sliced(deliveryRows).map((n) => (
                        <tr key={n.id}>
                          <td>{n.number}</td>
                          <td>
                            {n.customer || sources.find((s) => s.id === n.source_id)?.customer}
                          </td>
                          <td>{day(n.at)}</td>
                          <td>{n.created_by}</td>
                          <td>
                            <button
                              className={primaryBtn}
                              onClick={() => {
                                setSelected({ id: n.source_id, channel: n.channel });
                                setPage(0);
                              }}
                            >
                              Open
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                ) : section === "approvals" || selected ? (
                  <>
                    <thead>
                      <tr>
                        <th>Product / receipt</th>
                        <th>Customer / business</th>
                        <th>Sales date</th>
                        <th>Qty bought</th>
                        <th>Return date</th>
                        <th>Qty returned</th>
                        <th>Credit / refund</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sliced(shownReturns).map((r) => (
                        <tr key={r.id}>
                          <td>
                            <b>{r.product_name}</b>
                            <div>{r.source_number}</div>
                          </td>
                          <td>{r.buyer_id === ws.id ? r.seller_name : r.customer}</td>
                          <td>{day(r.source_at)}</td>
                          <td>{r.bought_quantity}</td>
                          <td>{day(r.created_at)}</td>
                          <td>{r.quantity}</td>
                          <td>
                            {money(r.credit)}
                            <div className="text-xs">Refund paid {money(r.refund_paid)}</div>
                          </td>
                          <td>{statusName(r.status)}</td>
                          <td>
                            <button className={ghostBtn} onClick={() => setReview(r)}>
                              Open return
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                ) : (
                  <>
                    <thead>
                      <tr>
                        <th>Receipt / order</th>
                        <th>Customer / business</th>
                        <th>Date</th>
                        <th>Subtotal</th>
                        <th>VAT</th>
                        <th>Discount</th>
                        <th>Amount</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sliced(sourceRows).map((s) => (
                        <tr key={`${s.channel}:${s.id}`}>
                          <td>{s.number}</td>
                          <td>{s.buyer_id === ws.id ? s.seller_name : s.customer}</td>
                          <td>{day(s.at)}</td>
                          <td>{money(s.subtotal)}</td>
                          <td>{money(s.tax)}</td>
                          <td>{money(s.discount)}</td>
                          <td>{money(s.total)}</td>
                          <td>
                            <button
                              className={primaryBtn}
                              onClick={() => {
                                setSelected({ id: s.id, channel: s.channel });
                                setPage(0);
                              }}
                            >
                              Open
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}
              </table>
            </div>
            {!rows.length && (
              <Empty>
                {mode === "delivery-notes" && !selected
                  ? "No linked delivery notes in this location. Delivery documents appear after fulfillment."
                  : "No matching records in this location."}
              </Empty>
            )}
            <div className="flex justify-between items-center text-xs text-slate-500">
              <span>
                {rows.length} records · Page {current + 1} of {pages}
              </span>
              <div className="flex gap-2">
                <button
                  className={ghostBtn}
                  disabled={current === 0}
                  onClick={() => setPage(current - 1)}
                >
                  Previous
                </button>
                <button
                  className={ghostBtn}
                  disabled={current + 1 >= pages}
                  onClick={() => setPage(current + 1)}
                >
                  Next
                </button>
              </div>
            </div>
            {sources.length >= 1000 && (
              <p role="status" className="text-xs">
                Showing the first 1,000 source records. Select a location to narrow this list.
              </p>
            )}
          </section>
        </>
      )}
      {requestItem && (
        <ReturnRequest
          key={`${requestItem.source.id}:${requestItem.item.id}`}
          ws={ws}
          {...requestItem}
          returns={returns}
          onClose={() => setRequestItem(undefined)}
          onDone={async () => {
            setRequestItem(undefined);
            await refresh();
          }}
        />
      )}
      {review && (
        <ReturnReview
          key={`${review.id}:${review.status}`}
          ws={ws}
          value={review}
          onClose={() => setReview(undefined)}
          onSource={() => {
            setSelected({ id: review.source_id, channel: review.channel });
            setReview(undefined);
            setPage(0);
          }}
          onDone={async () => {
            setReview(undefined);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function ReturnRequest({
  ws,
  source,
  item,
  returns,
  onClose,
  onDone,
}: {
  ws: Workspace;
  source: ReturnSource;
  item: ReturnItem;
  returns: SalesReturn[];
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [batch, setBatch] = useState(
    item.batches.find((b) => remainingReturnQuantity(source, item, returns, b.id) > 0)?.id ?? "",
  );
  const [quantity, setQuantity] = useState(1),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [attempt, setAttempt] = useState<{
    id: string;
    batch: string;
    quantity: number;
    reason: string;
  }>();
  const max = remainingReturnQuantity(source, item, returns, batch);
  const save = async () => {
    const payload = attempt ?? { id: crypto.randomUUID(), batch, quantity, reason };
    setAttempt(payload);
    setBusy(true);
    setError("");
    try {
      await SalesReturnsService.request(
        ws.id,
        source,
        item.id,
        payload.batch,
        payload.quantity,
        payload.reason,
        payload.id,
      );
      toast.success("Return requested");
      await onDone();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Return ${item.name}`}
      contained
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="overflow-y-auto p-5 space-y-4">
        <p className="text-sm">
          {source.number} · {source.customer}
        </p>
        <fieldset disabled={busy || !!attempt} className="space-y-4">
          <Field label="Original batch">
            <select
              className={inputCls}
              value={batch}
              onChange={(e) => {
                setBatch(e.target.value);
                setQuantity(1);
              }}
            >
              {item.batches.map((b) => (
                <option
                  key={b.id}
                  value={b.id}
                  disabled={remainingReturnQuantity(source, item, returns, b.id) < 1}
                >
                  {b.number} · Exp {b.expiry} ·{" "}
                  {remainingReturnQuantity(source, item, returns, b.id)} returnable
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quantity">
            <input
              className={inputCls}
              type="number"
              min={1}
              max={max}
              step={1}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
            />
          </Field>
          <Field label="Reason">
            <textarea
              className={inputCls}
              minLength={3}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </fieldset>
        <p className="text-xs text-slate-500">
          Credit uses the original price, discount and tax. Stock changes only through the return
          workflow.
          {source.buyer_id
            ? source.seller_id === ws.id
              ? " The pharmacy must confirm this request before any stock is set aside."
              : " These units will be set aside until the supplier responds."
            : ""}
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error} Retry uses the same request.
          </p>
        )}
      </div>
      <div className="border-t p-4 flex justify-end gap-2 shrink-0">
        <button className={ghostBtn} disabled={busy} onClick={onClose}>
          Close
        </button>
        <button
          className={primaryBtn}
          disabled={
            busy ||
            (!attempt &&
              (!batch ||
                !Number.isInteger(quantity) ||
                quantity < 1 ||
                quantity > max ||
                reason.trim().length < 3))
          }
          onClick={() => void save()}
        >
          {busy ? "Saving…" : attempt ? "Retry same request" : "Submit return"}
        </button>
      </div>
    </Modal>
  );
}

function ReturnReview({
  ws,
  value: r,
  onClose,
  onSource,
  onDone,
}: {
  ws: Workspace;
  value: SalesReturn;
  onClose: () => void;
  onSource: () => void;
  onDone: () => Promise<void>;
}) {
  const [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [amount, setAmount] = useState(Math.max(0, r.refund_due - r.refund_paid)),
    [method, setMethod] = useState("bank"),
    [reference, setReference] = useState("");
  const [attempt, setAttempt] = useState<{
    id: string;
    amount: number;
    method: string;
    reference: string;
  }>();
  const run = async (
    action: "accept" | "decline" | "approve" | "reject" | "cancel" | "ship" | "receive",
  ) => {
    setBusy(true);
    setError("");
    try {
      await SalesReturnsService.update(ws.id, r.id, action, note);
      toast.success("Return updated");
      await onDone();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const refund = async () => {
    const payload = attempt ?? { id: crypto.randomUUID(), amount, method, reference };
    setAttempt(payload);
    setBusy(true);
    setError("");
    try {
      await SalesReturnsService.refund(
        ws.id,
        r.id,
        payload.amount,
        payload.method,
        payload.reference,
        payload.id,
      );
      toast.success("Refund recorded");
      await onDone();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`${r.number} · ${statusName(r.status)}`}
      contained
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="overflow-y-auto p-5 space-y-4">
        <button className={ghostBtn} disabled={busy} onClick={onSource}>
          View original sale {r.source_number}
        </button>
        <p className="text-sm">
          <b>{r.product_name}</b> · {r.quantity} units · {money(r.credit)}
        </p>
        <p className="text-sm">Reason: {r.reason}</p>
        {r.credit_number && (
          <div className="rounded-xl bg-blue-50 p-3 text-sm">
            <b>Credit note {r.credit_number}</b>
            <p>
              Credited {money(r.credit)} · Refund due {money(r.refund_due)} · Paid{" "}
              {money(r.refund_paid)}
            </p>
            <p className="text-xs">Returned goods are quarantined pending inventory review.</p>
          </div>
        )}
        <h4 className="font-bold text-sm">Status history</h4>
        <ol className="space-y-2 text-xs">
          {r.events.map((e) => (
            <li key={e.id} className="border-l-2 border-blue-200 pl-3">
              <b className="capitalize">{e.action.replaceAll("_", " ")}</b> · {day(e.created_at)}
              {e.note && <p className="text-slate-500">{e.note}</p>}
            </li>
          ))}
        </ol>
        {r.status !== "received" && !["rejected", "cancelled"].includes(r.status) && (
          <Field label="Review note / receipt and condition">
            <textarea
              className={inputCls}
              disabled={busy}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
            />
          </Field>
        )}
        {r.can_review && r.status === "received" && r.refund_due > r.refund_paid && (
          <fieldset className="border rounded-xl p-3 space-y-3" disabled={busy || !!attempt}>
            <legend className="text-sm font-bold px-1">Record an actual refund payment</legend>
            <Field label="Amount">
              <input
                className={inputCls}
                type="number"
                min="0.01"
                step="0.01"
                max={r.refund_due - r.refund_paid}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </Field>
            <Field label="Method">
              <select
                className={inputCls}
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                {["bank", "cash", "mpesa", "tigopesa", "airtel", "card"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Payment reference">
              <input
                className={inputCls}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                maxLength={200}
              />
            </Field>
          </fieldset>
        )}
        {error && (
          <p role="alert" className="text-red-600 text-sm">
            {error}
          </p>
        )}
      </div>
      <div className="shrink-0 border-t p-4 flex flex-wrap gap-2 justify-end">
        <button className={ghostBtn} disabled={busy} onClick={onClose}>
          Close
        </button>
        {["awaiting_customer", "pending"].includes(r.status) && r.requester_business === ws.id && (
          <button
            className={ghostBtn}
            disabled={busy || note.trim().length < 3}
            onClick={() => void run("cancel")}
          >
            Withdraw request
          </button>
        )}
        {r.status === "awaiting_customer" && (
          <p className="text-sm text-slate-500 mr-auto">
            Waiting for the pharmacy to confirm the products and quantities.
          </p>
        )}
        {r.status === "awaiting_customer" && r.buyer_id === ws.id && (
          <>
            <button
              className={ghostBtn}
              disabled={busy || note.trim().length < 3}
              onClick={() => void run("decline")}
            >
              Decline return
            </button>
            <button className={primaryBtn} disabled={busy} onClick={() => void run("accept")}>
              Confirm return request
            </button>
          </>
        )}
        {r.can_review && r.status === "pending" && (
          <>
            <button
              className={ghostBtn}
              disabled={busy || note.trim().length < 3}
              onClick={() => void run("reject")}
            >
              Reject
            </button>
            <button className={primaryBtn} disabled={busy} onClick={() => void run("approve")}>
              Approve
            </button>
          </>
        )}
        {r.status === "approved" && r.buyer_id === ws.id && (
          <button className={primaryBtn} disabled={busy} onClick={() => void run("ship")}>
            Confirm return dispatched
          </button>
        )}
        {r.can_review && (r.status === "shipped" || (r.status === "approved" && !r.buyer_id)) && (
          <button
            className={primaryBtn}
            disabled={busy || note.trim().length < 3}
            onClick={() => void run("receive")}
          >
            Confirm physical receipt
          </button>
        )}
        {r.can_review && r.status === "received" && r.refund_due > r.refund_paid && (
          <button
            className={primaryBtn}
            disabled={
              busy ||
              (!attempt &&
                (amount <= 0 ||
                  amount > r.refund_due - r.refund_paid ||
                  reference.trim().length < 3))
            }
            onClick={() => void refund()}
          >
            {attempt ? "Retry same refund" : "Record refund"}
          </button>
        )}
      </div>
    </Modal>
  );
}
