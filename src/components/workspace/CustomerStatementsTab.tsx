import { useState, useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { SupplierSalesService, BusinessHoursService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { statementBounds, statementCsv } from "@/lib/customer-statement";
import { formatNumber } from "@/lib/utils";
import { BRAND } from "@/lib/brand";
import { Field, SectionHeader, cardCls, errorText, ghostBtn, inputCls } from "./ws-ui";
export function CustomerStatementsTab({
  ws,
  initialCustomerId,
  onViewOrder,
}: {
  ws: Workspace;
  initialCustomerId?: string | undefined;
  onViewOrder: (id: string) => void;
}) {
  const [customer, setCustomer] = useState(initialCustomerId ?? ""),
    [search, setSearch] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [page, setPage] = useState(0),
    [size, setSize] = useState(25);
  const printId = useId().replaceAll(":", "");
  const { user } = useAuth();
  const customers = useQuery({
    queryKey: ["supplier-customers", ws.id, ws.access?.revision],
    queryFn: () => SupplierSalesService.customers(ws.id),
    retry: false,
  });
  const clock = useQuery({
    queryKey: ["statement-clock", ws.id, ws.access?.revision],
    queryFn: () => BusinessHoursService.load(ws.id),
    retry: false,
  });
  let bounds: { from: string | null; to: string | null } | undefined,
    rangeError = "";
  try {
    if (clock.data) bounds = statementBounds(from, to, clock.data.configuration.timezone);
  } catch (e) {
    rangeError = errorText(e);
  }
  const query = useQuery({
    queryKey: [
      "customer-statements",
      ws.id,
      user?.id,
      ws.role,
      ws.access?.revision,
      customer,
      bounds?.from,
      bounds?.to,
    ],
    queryFn: () => SupplierSalesService.statement(ws.id, customer, bounds!.from, bounds!.to),
    enabled: !!customer && !!bounds && !rangeError,
    retry: false,
    refetchInterval: 15000,
  });
  const data = query.data,
    rows = (customers.data ?? []).filter(
      (c) =>
        `${c.full_name} ${c.phone ?? ""} ${c.email ?? ""}`
          .toLowerCase()
          .includes(search.toLowerCase()) || c.id === customer,
    );
  const pages = Math.max(1, Math.ceil((data?.entries.length ?? 0) / size)),
    currentPage = Math.min(page, pages - 1);
  const download = () => {
    if (!data) return;
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + statementCsv(data)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `customer-statement-${data.customer.id}-${from || "all"}-${to || "current"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const print = () => {
    const style = document.createElement("style");
    style.textContent = `@media print{@page{size:A4;margin:12mm}body *{visibility:hidden}#${printId},#${printId} *{visibility:visible}#${printId}{position:absolute;left:0;top:0;width:100%}#${printId} .statement-screen-only{display:none}}`;
    document.head.appendChild(style);
    try {
      window.print();
    } finally {
      style.remove();
    }
  };
  return (
    <div className="business-dashboard space-y-4">
      <SectionHeader
        title="Customer Statements"
        subtitle="Linked sales invoices, payments, return credits and refunds"
      />
      <section className={`${cardCls} p-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4`}>
        <Field label="Find customer">
          <input
            className={inputCls}
            placeholder="Name, phone or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </Field>
        <Field label="Customer">
          <select
            className={inputCls}
            value={customer}
            onChange={(e) => {
              setCustomer(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Select customer</option>
            {rows.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
                {c.connected_pharmacy_id ? " · Connected pharmacy" : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="From">
          <input
            className={inputCls}
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(0);
            }}
          />
        </Field>
        <Field label="To">
          <input
            className={inputCls}
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(0);
            }}
          />
        </Field>
      </section>
      {(customers.isError || clock.isError || query.isError || rangeError) && (
        <p role="alert" className="text-red-700">
          {rangeError || errorText(customers.error ?? clock.error ?? query.error)}{" "}
          <button
            className={ghostBtn}
            onClick={() => {
              void customers.refetch();
              void clock.refetch();
              if (customer && bounds && !rangeError) void query.refetch();
            }}
          >
            Retry statement
          </button>
        </p>
      )}
      {!customer ? (
        <p className={`${cardCls} p-6 text-sm`}>Select a customer to view their statement.</p>
      ) : (clock.isPending || query.isLoading) && !rangeError ? (
        <p role="status">Loading customer statement…</p>
      ) : (
        data &&
        !query.isError && (
          <>
            <div className="flex flex-wrap justify-between gap-2">
              <p className="text-xs text-slate-500">
                Negative balances are customer credit. Quotes are excluded; recorded advance
                payments remain visible.
              </p>
              <div className="flex gap-2">
                <button
                  className={ghostBtn}
                  disabled={query.isFetching}
                  onClick={() => void query.refetch()}
                >
                  Refresh
                </button>
                <button className={ghostBtn} onClick={download}>
                  Download CSV
                </button>
                <button className={ghostBtn} onClick={print}>
                  Print statement
                </button>
              </div>
            </div>
            <section id={printId} className={`${cardCls} p-5 space-y-4`}>
              <div className="flex flex-wrap justify-between gap-4 border-b pb-4">
                <div className="flex items-center gap-3">
                  <img src={BRAND.markUrl} alt="Afyadawa" className="w-11 h-11" />
                  <div>
                    <h2 className="font-black text-lg">{data.issuer.name}</h2>
                    <p className="text-xs">
                      {[data.issuer.address, data.issuer.city, data.issuer.phone]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
                <div className="text-sm">
                  <b>Customer Statement</b>
                  <p>
                    {from || "All recorded history"} — {to || "Current"}
                  </p>
                </div>
              </div>
              <div className="text-sm">
                <h3 className="font-bold">{data.customer.name}</h3>
                <p>
                  {[data.customer.phone, data.customer.email, data.customer.address]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  ["Opening balance", data.opening],
                  ["Charges / refunds", data.debits],
                  ["Payments / credits", data.credits],
                  ["Closing balance", data.closing],
                ].map(([label, value]) => (
                  <div className="rounded-xl bg-slate-50 p-3" key={label}>
                    <p className="text-xs text-slate-500">{label}</p>
                    <b className="text-lg">TZS {formatNumber(Number(value))}</b>
                  </div>
                ))}
              </div>
              <div className="statement-screen-only flex items-center gap-2 text-xs">
                <label>
                  Show entries{" "}
                  <select
                    aria-label="Statement page size"
                    className="rounded border p-1"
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
                <span>{data.entries.length} transactions</span>
              </div>
              <div className="overflow-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50">
                    <tr>
                      {[
                        "Date",
                        "Transaction",
                        "Reference / Order",
                        "Charge (TZS)",
                        "Credit (TZS)",
                        "Balance (TZS)",
                      ].map((label) => (
                        <th className="p-3" key={label}>
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.entries.map((e, index) => (
                      <tr
                        className={
                          index >= currentPage * size && index < (currentPage + 1) * size
                            ? "border-t"
                            : "border-t hidden print:table-row"
                        }
                        key={e.id}
                      >
                        <td className="p-3 whitespace-nowrap">
                          {new Date(e.at).toLocaleString(undefined, {
                            timeZone: clock.data?.configuration.timezone,
                          })}
                        </td>
                        <td className="p-3">{e.kind}</td>
                        <td className="p-3">
                          <p>{e.reference}</p>
                          <button
                            className="text-blue-600 underline statement-screen-only"
                            onClick={() => onViewOrder(e.order_id)}
                          >
                            {e.order_number}
                          </button>
                          <span className="hidden print:inline">{e.order_number}</span>
                        </td>
                        <td className="p-3">{formatNumber(e.debit)}</td>
                        <td className="p-3">{formatNumber(e.credit)}</td>
                        <td className="p-3 font-bold">{formatNumber(e.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.entries.length && (
                  <p className="p-6 text-sm">
                    No transactions in this period. The opening balance includes earlier recorded
                    activity.
                  </p>
                )}
              </div>
              <div className="statement-screen-only flex items-center justify-between text-xs">
                <p>
                  Page {currentPage + 1} of {pages}
                </p>
                <div className="flex gap-2">
                  <button
                    className={ghostBtn}
                    disabled={currentPage === 0}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    Previous
                  </button>
                  <button
                    className={ghostBtn}
                    disabled={currentPage >= pages - 1}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Negative balances are credit in the customer’s favour.
              </p>
              <p className="text-[10px] text-slate-500">
                Generated {new Date(data.generated_at).toLocaleString()} · Powered by Afyadawa
              </p>
            </section>
          </>
        )
      )}
    </div>
  );
}
