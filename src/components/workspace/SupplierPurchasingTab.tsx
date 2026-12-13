import { lazy, Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SupplierPurchasingService, WorkspaceService } from "@/lib/pharmacy-service";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { hasPermission } from "@/lib/access";
import { isNetworkFailure } from "@/lib/offline-sync";
import type { Workspace } from "@/lib/pharmacy-types";
import type { ProcurementDraftLine } from "@/lib/procurement";
import type {
  PurchaseReceipt,
  PurchaseReturn,
  PurchasingPage,
  VendorOrder,
} from "@/lib/supplier-purchasing";
import { purchaseTotals, purchasingStatus } from "@/lib/supplier-purchasing";
import { formatNumber } from "@/lib/utils";
import { PurchaseEntryForm } from "./PurchaseEntryForm";
import type { ReturnSourceLink } from "@/lib/sales-returns";
const ProcurementTab = lazy(() =>
  import("./ProcurementTab").then((m) => ({ default: m.ProcurementTab })),
);
const OrdersTab = lazy(() => import("./OrdersTab").then((m) => ({ default: m.OrdersTab })));
const SalesReturnsTab = lazy(() =>
  import("./SalesReturnsTab").then((m) => ({ default: m.SalesReturnsTab })),
);
import { Empty, Field, Modal, inputCls, primaryBtn, ghostBtn, errorText } from "./ws-ui";
import "./business-dashboard.css";
const money = (n: number) => `TZS ${formatNumber(n)}`;
const date = (s: string) =>
  new Date(s).toLocaleDateString("en-GB", { timeZone: "Africa/Dar_es_Salaam" });
type Attempt = { action: string; payload: Record<string, unknown>; request: string };
type Review = {
  action: string;
  id: string;
  title: string;
  revision?: number;
  return?: PurchaseReturn;
};

export function SupplierPurchasingTab({
  ws,
  userId,
  page,
  onNavigate,
  seed,
  navigationGuard,
}: {
  ws: Workspace;
  userId: string;
  page: PurchasingPage;
  onNavigate: (page: string) => void;
  seed?: ProcurementDraftLine[] | null;
  navigationGuard?: RefObject<null | (() => boolean)>;
}) {
  const scope = useInventoryScope(ws, true, false),
    qc = useQueryClient();
  const [source, setSource] = useState<"vendors" | "platform">(seed ? "platform" : "vendors");
  const [section, setSection] = useState(
    page === "goods-receiving"
      ? "invoice"
      : page === "purchase-returns"
        ? "returns"
        : page === "purchase-approvals"
          ? "list"
          : "new",
  );
  const [platformPage, setPlatformPage] = useState<"approvals" | "orders" | "returns">(
    page === "purchase-returns" ? "returns" : page === "goods-receiving" ? "orders" : "approvals",
  );
  const [order, setOrder] = useState<VendorOrder>(),
    [receipt, setReceipt] = useState<PurchaseReceipt>();
  const [platformOrder, setPlatformOrder] = useState<string>();
  const [platformReturn, setPlatformReturn] = useState<ReturnSourceLink>();
  const [review, setReview] = useState<Review>(),
    [note, setNote] = useState(""),
    [amount, setAmount] = useState(""),
    [method, setMethod] = useState("bank"),
    [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState(""),
    [uncertain, setUncertain] = useState<Attempt>();
  const [search, setSearch] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [vendor, setVendor] = useState(""),
    [status, setStatus] = useState(page === "purchase-approvals" ? "pending" : ""),
    [size, setSize] = useState(10),
    [index, setIndex] = useState(0),
    [editor, setEditor] = useState(0);
  const request = useRef<{ key: string; value: Attempt } | undefined>(undefined);
  const query = useQuery({
    queryKey: scope.key("supplier-purchasing", scope.branch),
    queryFn: () => SupplierPurchasingService.snapshot(ws.id, scope.branch),
    enabled: scope.ready && !!scope.branch && source === "vendors",
    retry: false,
    refetchInterval: 15000,
  });
  const data = query.data;
  useEffect(() => {
    if (data)
      setReceipt((current) =>
        current ? data.receipts.find((r) => r.id === current.id) : undefined,
      );
  }, [data]);
  const canWrite = hasPermission(ws, "procurement.manage", scope.branch, true);
  const canReceive = canWrite && hasPermission(ws, "inventory.receive", scope.branch, true);
  const batchReferences = useQuery({
    queryKey: scope.key("receiving-batch-dates", scope.branch),
    queryFn: () => WorkspaceService.getBatches(ws.id, [scope.branch!]),
    enabled:
      scope.ready &&
      !!scope.branch &&
      source === "vendors" &&
      page === "goods-receiving" &&
      canReceive &&
      hasPermission(ws, "inventory.view", scope.branch),
    staleTime: 60000,
    retry: false,
  });
  const canApprove =
    canWrite && (ws.role === "owner" || ws.role === "admin" || ws.role === "manager");
  useEffect(() => {
    const guard = () => {
      if (!busy && !dirty && !review && !uncertain) return true;
      toast.info("Save or cancel the current purchasing form before leaving.");
      return false;
    };
    if (navigationGuard) navigationGuard.current = guard;
    const leaving = (e: BeforeUnloadEvent) => {
      if (dirty || busy || uncertain) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", leaving);
    return () => {
      if (navigationGuard?.current === guard) navigationGuard.current = null;
      window.removeEventListener("beforeunload", leaving);
    };
  }, [navigationGuard, busy, dirty, review, uncertain]);
  useEffect(
    () =>
      scope.registerBranchGuard(() => {
        if (!busy && !dirty && !review && !uncertain) return true;
        toast.info("Finish or close the purchasing form before changing warehouse.");
        return false;
      }),
    [scope.registerBranchGuard, busy, dirty, review, uncertain],
  );
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["ws", ws.id] }),
      qc.invalidateQueries({ queryKey: ["entry", ws.id] }),
      qc.invalidateQueries({ queryKey: ["supplier-sales"] }),
      qc.invalidateQueries({ queryKey: ["procurement"] }),
    ]);
    await query.refetch();
  };
  const run = async (
    action: string,
    payload: Record<string, unknown>,
    done?: () => void,
    existing?: Attempt,
  ) => {
    const key = JSON.stringify([action, payload]);
    const value =
      existing ??
      (request.current?.key === key
        ? request.current.value
        : { action, payload, request: crypto.randomUUID() });
    request.current = { key, value };
    setBusy(true);
    setError("");
    try {
      await SupplierPurchasingService.action(
        ws.id,
        scope.branch,
        value.action,
        value.payload,
        value.request,
      );
      request.current = undefined;
      setUncertain(undefined);
      setDirty(false);
      setReview(undefined);
      done?.();
      await refresh();
      toast.success("Purchasing records updated");
    } catch (e) {
      setError(errorText(e));
      if (isNetworkFailure(e)) setUncertain(value);
    } finally {
      setBusy(false);
    }
  };
  const navigate = (next: string) => {
    if (busy || uncertain) return;
    if (dirty) {
      toast.info("Save or cancel the current form first.");
      return;
    }
    setOrder(undefined);
    setReceipt(undefined);
    if (next === "platform") {
      setSource("platform");
    } else {
      setSource("vendors");
      setSection(next);
      setIndex(0);
    }
    setError("");
  };
  const openReview = (v: Review) => {
    setNote("");
    setAmount(v.return ? String(v.return.credit - v.return.refund_paid) : "");
    setReference("");
    setReview(v);
  };

  const actor = (name?: string | null, id?: string | null) =>
    name?.trim() || (id === userId ? "You" : id ? "User " + id.slice(0, 8) : "Unavailable");
  const pending =
    review?.action === "show_return" && review.return?.status === "pending"
      ? review.return
      : undefined;
  const privileged = ws.role === "owner" || ws.role === "admin";
  const canDecide = pending && canApprove && (pending.requested_by !== userId || privileged);
  const canWithdraw = pending && canWrite && (pending.requested_by === userId || privileged);
  const matches = (text: string, at: string, supplierId?: string, rowStatus?: string) =>
    text.toLowerCase().includes(search.toLowerCase()) &&
    (!from || at.slice(0, 10) >= from) &&
    (!to || at.slice(0, 10) <= to) &&
    (!vendor || supplierId === vendor) &&
    (!status || rowStatus === status);
  const orderRows = (data?.orders ?? []).filter((o) =>
    matches(`${o.number} ${o.supplier}`, o.created_at, o.supplier_id, o.status),
  );
  const receiptRows = (data?.receipts ?? []).filter((r) =>
    matches(
      `${r.number} ${r.invoice} ${r.supplier} ${r.items.map((i) => i.name).join(" ")}`,
      r.received_date,
      r.supplier_id,
      r.status,
    ),
  );
  const materialRows = receiptRows
    .flatMap((receipt) => receipt.items.map((item) => ({ receipt, item })))
    .filter(({ receipt, item }) =>
      `${receipt.number} ${receipt.invoice} ${receipt.supplier} ${item.name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    );
  const returnRows = (data?.returns ?? []).filter((r) =>
    matches(
      `${r.number} ${r.product_name} ${r.supplier} ${r.invoice}`,
      r.created_at,
      data?.receipts.find((s) => s.number === r.receipt_number)?.supplier_id,
      r.status,
    ),
  );
  const shownOrders =
    section === "order"
      ? orderRows.filter((o) => ["approved", "partial"].includes(o.status))
      : orderRows;
  const listRows =
    page === "purchase-returns" && section === "approvals"
      ? returnRows
      : (page === "goods-receiving" && section === "material") || page === "purchase-returns"
        ? materialRows
        : shownOrders;
  const pages = Math.max(1, Math.ceil(listRows.length / size)),
    current = Math.min(index, pages - 1);
  const slice = <T,>(rows: T[]) => rows.slice(current * size, (current + 1) * size);
  const totals = (o: VendorOrder) => purchaseTotals(o.items, o.tax_rate);
  const activeTab = source === "platform" ? "platform" : section;
  const sections = {
    purchasing: ["new", "list"],
    "goods-receiving": ["invoice", "order", "material"],
    "purchase-returns": ["returns", "approvals"],
    "purchase-approvals": ["list"],
  }[page];
  const receiving = page === "goods-receiving";
  const toolbar = (
    <div
      className={
        receiving
          ? "flex flex-wrap items-center bg-white shadow-sm p-3"
          : "flex flex-wrap gap-2 items-center bg-white border-b rounded-t-xl p-3"
      }
    >
      {[...sections, "platform"].map((s) => (
        <button
          key={s}
          aria-pressed={activeTab === s}
          disabled={busy || !!uncertain}
          className={`px-4 py-3 rounded-md text-xs ${receiving ? "uppercase font-medium" : "font-semibold"} ${activeTab === s ? (receiving ? "bg-[#03a9f4] text-white shadow-lg" : "bg-blue-600 text-white shadow-sm") : "text-slate-600 hover:bg-slate-50"}`}
          onClick={() => navigate(s)}
        >
          {
            {
              new: "New",
              list: page === "purchase-approvals" ? "Purchase Approvals" : "Order List",
              invoice: "Invoice Receiving",
              order: "Order Receiving",
              material: "Material Received",
              platform: "Afyadawa supplier orders",
              returns: "Returns",
              approvals: "Approvals",
            }[s]
          }
        </button>
      ))}
    </div>
  );
  const filters = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <Field label="Supplier">
        <select
          className={inputCls}
          value={vendor}
          onChange={(e) => {
            setVendor(e.target.value);
            setIndex(0);
          }}
        >
          <option value="">All suppliers</option>
          {data?.suppliers.map((s) => (
            <option value={s.id} key={s.id}>
              {s.name}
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
            setIndex(0);
          }}
        />
      </Field>
      <Field label="To">
        <input
          type="date"
          min={from}
          className={inputCls}
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setIndex(0);
          }}
        />
      </Field>
      <Field label="Search">
        <input
          className={inputCls}
          value={search}
          placeholder="Order, invoice or product…"
          onChange={(e) => {
            setSearch(e.target.value);
            setIndex(0);
          }}
        />
      </Field>
      <Field label="Status">
        <select
          className={inputCls}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setIndex(0);
          }}
        >
          <option value="">All</option>
          {[
            "draft",
            "pending",
            "approved",
            "partial",
            "received",
            "rejected",
            "cancelled",
            "posted",
            "reversed",
          ].map((s) => (
            <option key={s} value={s}>
              {purchasingStatus(s)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Show entries">
        <select
          className={inputCls}
          value={size}
          onChange={(e) => {
            setSize(Number(e.target.value));
            setIndex(0);
          }}
        >
          {[10, 25, 50, 100].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </Field>
    </div>
  );
  const pagination = (
    <footer className="flex items-center justify-between gap-2 text-xs text-slate-500">
      <span>
        {listRows.length} records · Page {current + 1} of {pages}
      </span>
      <div className="flex gap-2">
        <button className={ghostBtn} disabled={current === 0} onClick={() => setIndex(current - 1)}>
          Previous
        </button>
        <button
          className={ghostBtn}
          disabled={current + 1 >= pages}
          onClick={() => setIndex(current + 1)}
        >
          Next
        </button>
      </div>
    </footer>
  );
  return (
    <div className={receiving ? "business-dashboard" : "business-dashboard space-y-2"}>
      {toolbar}
      {source === "platform" ? (
        <>
          <div className="flex flex-wrap gap-2">
            {(["approvals", "orders", "returns"] as const).map((p) => (
              <button
                key={p}
                className={platformPage === p ? primaryBtn : ghostBtn}
                onClick={() => setPlatformPage(p)}
              >
                {p === "approvals"
                  ? "Requests & approvals"
                  : p === "orders"
                    ? "Orders & receiving"
                    : "Purchase returns"}
              </button>
            ))}
          </div>
          <Suspense fallback={<Empty>Loading linked purchasing workflow…</Empty>}>
            {platformPage === "approvals" ? (
              <ProcurementTab
                ws={ws}
                userId={userId}
                seed={seed ?? null}
                onBack={() => onNavigate("overview")}
                onOrders={() => setPlatformPage("orders")}
              />
            ) : platformPage === "orders" ? (
              <OrdersTab
                key={platformOrder ?? "all"}
                ws={ws}
                initialSide="buyer"
                initialOrderId={platformOrder}
                lockSide
                onReturn={(source) => {
                  setPlatformReturn(source);
                  setPlatformPage("returns");
                }}
              />
            ) : (
              <SalesReturnsTab
                ws={ws}
                purchaseOnly
                initialSource={platformReturn}
                onOpenOrder={(id) => {
                  setPlatformOrder(id);
                  setPlatformPage("orders");
                }}
              />
            )}
          </Suspense>
        </>
      ) : (
        <>
          {page !== "goods-receiving" && (
            <p className="text-xs text-slate-500">
              Purchases from contacts managed by your business.{" "}
              {page === "purchase-returns"
                ? "Approval confirms goods sent back and deducts stock once; record money received separately."
                : "Use the warehouse selected at the top. Stock is added only when goods are received."}
            </p>
          )}
          {error && (
            <p role="alert" className="bd-warning">
              {error}
            </p>
          )}
          {uncertain && (
            <div className="bd-warning">
              The result could not be confirmed. Retry this same action before continuing.
              <button
                className={ghostBtn}
                disabled={busy}
                onClick={() =>
                  void run(
                    uncertain.action,
                    uncertain.payload,
                    () => {
                      setOrder(undefined);
                      setReceipt(undefined);
                      setSection(page === "goods-receiving" ? "material" : "list");
                      setEditor((n) => n + 1);
                    },
                    uncertain,
                  )
                }
              >
                Retry same action
              </button>
            </div>
          )}
          {query.isError ? (
            <p role="alert" className="bd-warning">
              {errorText(query.error)}{" "}
              <button className={ghostBtn} onClick={() => void query.refetch()}>
                Retry loading
              </button>
            </p>
          ) : !scope.branch ? (
            <Empty>Select an active warehouse at the top.</Empty>
          ) : !data ? (
            <Empty>Loading purchasing records…</Empty>
          ) : (
            <fieldset disabled={busy || !!uncertain} className="min-w-0 space-y-4">
              {section !== "invoice" && !data.suppliers.some((s) => s.active) && (
                <Empty>
                  Open Suppliers in the Purchasing menu to add a supplier. No sample records are
                  created.
                </Empty>
              )}
              {section === "new" || (page === "goods-receiving" && section === "invoice") ? (
                <section className={receiving ? undefined : "bd-card"}>
                  <PurchaseEntryForm
                    key={`${editor}:${order?.id ?? "new"}`}
                    data={data}
                    receiving={page === "goods-receiving"}
                    batches={batchReferences.data}
                    order={order}
                    busy={busy}
                    locked={page === "goods-receiving" ? !canReceive : !canWrite}
                    onDirty={() => setDirty(true)}
                    onCancel={() => {
                      setDirty(false);
                      setOrder(undefined);
                      setEditor((n) => n + 1);
                      setSection(page === "goods-receiving" ? "invoice" : "list");
                    }}
                    onSave={(payload) =>
                      void run(
                        page === "goods-receiving" ? "receive" : "save_order",
                        payload,
                        () => {
                          setOrder(undefined);
                          setSection(page === "goods-receiving" ? "material" : "list");
                          setEditor((n) => n + 1);
                        },
                      )
                    }
                  />
                </section>
              ) : order && section === "receive" ? (
                <section className="bd-card space-y-3">
                  <h2 className="font-bold">
                    Receive {order.number} · {order.supplier}
                  </h2>
                  <PurchaseEntryForm
                    key={order.id}
                    data={data}
                    receiving
                    batches={batchReferences.data}
                    order={order}
                    busy={busy}
                    locked={!canReceive}
                    onDirty={() => setDirty(true)}
                    onCancel={() => {
                      setOrder(undefined);
                      setDirty(false);
                      setSection("order");
                    }}
                    onSave={(payload) =>
                      void run("receive", payload, () => {
                        setOrder(undefined);
                        setSection(page === "goods-receiving" ? "material" : "list");
                      })
                    }
                  />
                </section>
              ) : receipt ? (
                <section className="bd-card space-y-3">
                  <div className="flex justify-between items-center">
                    <h2 className="font-bold">
                      {receipt.number} · {receipt.supplier}
                    </h2>
                    <button className={ghostBtn} onClick={() => setReceipt(undefined)}>
                      Back
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Invoice {receipt.invoice} · {date(receipt.received_date)} ·{" "}
                    {purchasingStatus(receipt.status)} · Received by {receipt.created_by_name}
                  </p>
                  <PurchaseTable
                    headings={[
                      "Product name",
                      "Received qty",
                      "Returned / pending",
                      "Batch / expiry",
                      "Buy price",
                      "Amount",
                      "Action",
                    ]}
                    empty={!receipt.items.length}
                  >
                    {receipt.items.map((i) => (
                      <tr key={i.id}>
                        <td>{i.name}</td>
                        <td>{i.quantity}</td>
                        <td>{i.returned}</td>
                        <td>
                          {i.batch_number}
                          <span className="block text-xs text-slate-500">
                            {date(i.expiry_date)}
                          </span>
                        </td>
                        <td>{money(i.unit_cost)}</td>
                        <td>{money(i.quantity * i.unit_cost)}</td>
                        <td>
                          {page === "purchase-returns" && receipt.status === "posted" && (
                            <button
                              className={primaryBtn}
                              disabled={
                                !canWrite || Math.min(i.quantity - i.returned, i.available) < 1
                              }
                              onClick={() =>
                                openReview({
                                  action: "request_return",
                                  id: i.id,
                                  title: `Return ${i.name}`,
                                })
                              }
                            >
                              Return
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </PurchaseTable>
                  <div className="text-right font-bold">
                    Total buy {money(purchaseTotals(receipt.items, receipt.tax_rate).total)}
                  </div>
                  {receipt.reversal_note && <p>Correction: {receipt.reversal_note}</p>}
                  {page === "goods-receiving" && receipt.status === "posted" && (
                    <button
                      className={ghostBtn}
                      disabled={!canApprove}
                      onClick={() =>
                        openReview({
                          action: "reverse_receipt",
                          id: receipt.id,
                          title: "Reverse receipt for correction",
                        })
                      }
                    >
                      Correct / reverse receipt
                    </button>
                  )}
                  <p className="text-xs text-slate-500">
                    Posted records retain their history. Correct an unused receipt by reversing it,
                    then save the corrected invoice.
                  </p>
                </section>
              ) : (
                <section className="bd-card space-y-4">
                  {filters}
                  {page === "purchase-returns" && section === "approvals" ? (
                    <PurchaseTable
                      headings={[
                        "Product name",
                        "Receive date",
                        "Qty received",
                        "Return date",
                        "Qty returned",
                        "Refund / credit",
                        "Requested by",
                        "Approved by",
                        "Status",
                        "Action",
                      ]}
                      empty={!returnRows.length}
                    >
                      {slice(returnRows).map((r) => (
                        <tr key={r.id}>
                          <td>
                            <strong>{r.product_name}</strong>
                            <span className="block text-xs text-slate-500">
                              {r.supplier} · {r.receipt_number}
                            </span>
                          </td>
                          <td>{date(r.received_date)}</td>
                          <td>{r.bought_quantity}</td>
                          <td>{date(r.created_at)}</td>
                          <td>{r.quantity}</td>
                          <td>
                            {money(r.credit)}
                            <span className="block text-xs text-slate-500">
                              Received: {money(r.refund_paid)}
                            </span>
                          </td>
                          <td>{actor(r.requested_by_name, r.requested_by)}</td>
                          <td>
                            {r.status === "approved"
                              ? actor(r.reviewed_by_name, r.reviewed_by)
                              : "—"}
                          </td>
                          <td>{purchasingStatus(r.status)}</td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              <button
                                className={r.status === "pending" ? primaryBtn : ghostBtn}
                                onClick={() =>
                                  openReview({
                                    action: "show_return",
                                    id: r.id,
                                    title: r.number,
                                    return: r,
                                  })
                                }
                              >
                                {r.status === "pending" ? "Update status" : "Show"}
                              </button>
                              {r.status === "approved" && r.refund_paid < r.credit && (
                                <button
                                  className={primaryBtn}
                                  disabled={
                                    !hasPermission(ws, "finance.reconcile", scope.branch, true)
                                  }
                                  onClick={() =>
                                    openReview({
                                      action: "record_refund",
                                      id: r.id,
                                      title: "Record refund received",
                                      return: r,
                                    })
                                  }
                                >
                                  Record refund
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </PurchaseTable>
                  ) : (page === "goods-receiving" && section === "material") ||
                    page === "purchase-returns" ? (
                    <PurchaseTable
                      headings={[
                        "Product name",
                        "Quantity",
                        "Supplier",
                        "Price",
                        "Amount",
                        "Receive date",
                        "Batch / expiry",
                        "Status",
                        "Received by",
                        "Action",
                      ]}
                      empty={!materialRows.length}
                    >
                      {slice(materialRows).map(({ receipt: r, item: i }) => (
                        <tr key={i.id}>
                          <td>
                            <strong>{i.name}</strong>
                            <span className="block text-xs text-slate-500">
                              {r.number} · {r.invoice}
                            </span>
                          </td>
                          <td>
                            {i.quantity}
                            <span className="block text-xs text-slate-500">
                              {i.returned} returned / pending
                            </span>
                          </td>
                          <td>{r.supplier}</td>
                          <td>{money(i.unit_cost)}</td>
                          <td>{money(i.quantity * i.unit_cost)}</td>
                          <td>{date(r.received_date)}</td>
                          <td>
                            {i.batch_number}
                            <span className="block text-xs text-slate-500">
                              {date(i.expiry_date)}
                            </span>
                          </td>
                          <td>{purchasingStatus(r.status)}</td>
                          <td>{r.created_by_name}</td>
                          <td>
                            <button className={primaryBtn} onClick={() => setReceipt(r)}>
                              {page === "purchase-returns" ? "Show / Return" : "Open"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </PurchaseTable>
                  ) : (
                    <PurchaseTable
                      headings={[
                        "Order #",
                        "Supplier",
                        "Date",
                        "Products",
                        "Amount",
                        "Status",
                        "Action",
                      ]}
                      empty={!shownOrders.length}
                    >
                      {slice(shownOrders).map((o) => (
                        <tr key={o.id}>
                          <td>{o.number}</td>
                          <td>{o.supplier}</td>
                          <td>{date(o.created_at)}</td>
                          <td>{o.items.map((l) => `${l.quantity} × ${l.name}`).join(", ")}</td>
                          <td>{money(totals(o).total)}</td>
                          <td>{purchasingStatus(o.status)}</td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {o.status === "draft" && (
                                <>
                                  <button
                                    className={ghostBtn}
                                    disabled={!canWrite}
                                    onClick={() => {
                                      setOrder(o);
                                      setSection("new");
                                    }}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    className={primaryBtn}
                                    disabled={!canWrite}
                                    onClick={() =>
                                      void run("submit_order", { id: o.id, revision: o.revision })
                                    }
                                  >
                                    Submit
                                  </button>
                                </>
                              )}
                              {o.status === "pending" && (
                                <>
                                  <button
                                    className={primaryBtn}
                                    disabled={
                                      !canApprove ||
                                      (o.created_by === userId &&
                                        !["owner", "admin"].includes(ws.role))
                                    }
                                    onClick={() =>
                                      void run("approve_order", { id: o.id, revision: o.revision })
                                    }
                                  >
                                    Approve
                                  </button>
                                  <button
                                    className={ghostBtn}
                                    disabled={!canApprove}
                                    onClick={() =>
                                      openReview({
                                        action: "reject_order",
                                        id: o.id,
                                        revision: o.revision,
                                        title: "Reject purchase order",
                                      })
                                    }
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {["approved", "partial"].includes(o.status) && (
                                <button
                                  className={primaryBtn}
                                  disabled={!canReceive}
                                  onClick={() => {
                                    setOrder(o);
                                    setSection("receive");
                                  }}
                                >
                                  Receive
                                </button>
                              )}
                              {["draft", "pending", "approved"].includes(o.status) && (
                                <button
                                  className={ghostBtn}
                                  disabled={!canWrite}
                                  onClick={() =>
                                    openReview({
                                      action: "cancel_order",
                                      id: o.id,
                                      revision: o.revision,
                                      title: "Cancel purchase order",
                                    })
                                  }
                                >
                                  Cancel
                                </button>
                              )}
                              <details>
                                <summary className="cursor-pointer text-xs text-blue-700 p-2">
                                  Details
                                </summary>
                                <div className="text-xs space-y-1 min-w-48">
                                  <p>
                                    {o.created_by_name} · {o.category} · VAT {o.tax_rate}%
                                  </p>
                                  {o.items.map((l) => (
                                    <p key={l.id}>
                                      {l.name}: {l.quantity} × {money(l.unit_cost)} · {l.received}{" "}
                                      received
                                    </p>
                                  ))}
                                  <p>{o.note}</p>
                                </div>
                              </details>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </PurchaseTable>
                  )}
                  {pagination}
                </section>
              )}
            </fieldset>
          )}
        </>
      )}
      {review && (
        <Modal
          title={review.title}
          contained
          onClose={() => {
            if (!busy && !uncertain) setReview(undefined);
          }}
        >
          <form
            className="flex flex-col min-h-0"
            onSubmit={(e) => {
              e.preventDefault();
              if (review.action === "show_return") {
                setReview(undefined);
                return;
              }
              void run(
                review.action,
                review.action === "request_return"
                  ? { item_id: review.id, quantity: Number(amount), reason: note }
                  : review.action === "record_refund"
                    ? { id: review.id, amount: Number(amount), method, reference }
                    : {
                        id: review.id,
                        ...(review.revision !== undefined ? { revision: review.revision } : {}),
                        note,
                      },
              );
            }}
          >
            <fieldset
              disabled={busy || !!uncertain}
              className="overflow-y-auto p-5 space-y-4 max-h-[65dvh]"
            >
              {review.return && (
                <>
                  <p>
                    {review.return.product_name} · {review.return.supplier}
                  </p>
                  <p>
                    {review.return.quantity} units · {money(review.return.credit)} ·{" "}
                    {purchasingStatus(review.return.status)}
                  </p>
                  <p>
                    Requested by{" "}
                    {actor(review.return.requested_by_name, review.return.requested_by)}
                  </p>
                  {review.return.status !== "pending" && (
                    <p>
                      {review.return.status === "approved"
                        ? "Approved"
                        : review.return.status === "rejected"
                          ? "Rejected"
                          : "Withdrawn"}{" "}
                      by {actor(review.return.reviewed_by_name, review.return.reviewed_by)}
                      {review.return.reviewed_at && " · " + date(review.return.reviewed_at)}
                    </p>
                  )}
                  <p>Reason: {review.return.reason}</p>
                  {pending && (
                    <div className="space-y-2">
                      <p className="text-sm text-slate-600">
                        {!canDecide
                          ? "An authorized owner, admin or another authorized manager must review this request."
                          : "Choose a status change, then confirm the details."}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={primaryBtn}
                          disabled={!canDecide || !canReceive}
                          onClick={() =>
                            openReview({
                              ...review,
                              action: "approve_return",
                              title: "Approve & send return",
                            })
                          }
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className={ghostBtn}
                          disabled={!canDecide}
                          onClick={() =>
                            openReview({
                              ...review,
                              action: "reject_return",
                              title: "Reject return",
                            })
                          }
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          className={ghostBtn}
                          disabled={!canWithdraw}
                          onClick={() =>
                            openReview({
                              ...review,
                              action: "cancel_return",
                              title: "Withdraw return",
                            })
                          }
                        >
                          Withdraw
                        </button>
                      </div>
                    </div>
                  )}
                  {review.return.review_note && <p>Review: {review.return.review_note}</p>}
                  {review.return.refunds.map((r, i) => (
                    <p key={i}>
                      Refund {money(r.amount)} · {r.method} · {r.reference} · {date(r.at)}
                    </p>
                  ))}
                </>
              )}
              {review.action === "request_return" && (
                <Field label="Return quantity">
                  <input
                    className={inputCls}
                    required
                    type="number"
                    min="1"
                    step="1"
                    max={(() => {
                      const i = receipt?.items.find((i) => i.id === review.id);
                      return i ? Math.min(i.quantity - i.returned, i.available) : 0;
                    })()}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </Field>
              )}
              {review.action === "record_refund" ? (
                <>
                  <Field label="Amount received (TZS)">
                    <input
                      className={inputCls}
                      required
                      type="number"
                      min="0.01"
                      step="0.01"
                      max={(review.return?.credit ?? 0) - (review.return?.refund_paid ?? 0)}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </Field>
                  <Field label="Payment method">
                    <select
                      className={inputCls}
                      value={method}
                      onChange={(e) => setMethod(e.target.value)}
                    >
                      {["bank", "cash", "mpesa", "airtel", "mixx", "card"].map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Payment reference">
                    <input
                      className={inputCls}
                      required
                      maxLength={200}
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                    />
                  </Field>
                  <p className="text-xs text-slate-500">
                    Record money actually received from your supplier. This does not send a payment.
                  </p>
                </>
              ) : (
                review.action !== "show_return" && (
                  <Field
                    label={
                      review.action === "request_return"
                        ? "Return reason"
                        : review.action === "approve_return"
                          ? "Supplier agreement / dispatch reference"
                          : "Reason"
                    }
                  >
                    <textarea
                      className={inputCls}
                      required
                      minLength={3}
                      maxLength={2000}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </Field>
                )
              )}
              {review.action === "reverse_receipt" && (
                <p className="text-xs text-slate-500">
                  Reversal removes the original stock only if it is unused and unreserved. The
                  original invoice stays in history.
                </p>
              )}
              {review.action === "approve_return" && (
                <p className="text-xs text-slate-500">
                  Confirm that the supplier agreed to the return and these goods are being sent
                  back. Approval deducts this quantity from the received batch.
                </p>
              )}
              {error && (
                <p role="alert" className="text-red-700">
                  {error}
                </p>
              )}
            </fieldset>
            <footer className="shrink-0 border-t p-4 flex justify-end gap-2">
              {uncertain && (
                <button
                  type="button"
                  className={primaryBtn}
                  disabled={busy}
                  onClick={() =>
                    void run(uncertain.action, uncertain.payload, undefined, uncertain)
                  }
                >
                  Retry same action
                </button>
              )}
              <button
                className={ghostBtn}
                type="button"
                disabled={busy || !!uncertain}
                onClick={() => setReview(undefined)}
              >
                Close
              </button>
              {review.action !== "show_return" && (
                <button className={primaryBtn} disabled={busy || !!uncertain}>
                  {busy ? "Saving…" : "Confirm"}
                </button>
              )}
            </footer>
          </form>
        </Modal>
      )}
    </div>
  );
}

function PurchaseTable({
  headings,
  children,
  empty,
}: {
  headings: string[];
  children: ReactNode;
  empty: boolean;
}) {
  return (
    <div className="bd-table-scroll">
      <table className="bd-table">
        <thead>
          <tr>
            {headings.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {empty && <Empty>No records match these filters.</Empty>}
    </div>
  );
}
