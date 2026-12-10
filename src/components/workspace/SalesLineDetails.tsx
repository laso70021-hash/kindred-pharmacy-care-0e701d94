import { useState } from "react";
import type { DailySale } from "@/lib/daily-dashboard";
import type { ReturnSourceLink } from "@/lib/sales-returns";
import { formatNumber } from "@/lib/utils";
import { Field, ghostBtn, inputCls } from "./ws-ui";

export function SalesLineDetails({
  sales,
  timezone,
  onReturn,
}: {
  sales: DailySale[];
  timezone: string;
  onReturn?: ((source: ReturnSourceLink) => void) | undefined;
}) {
  const [search, setSearch] = useState(""),
    [size, setSize] = useState(10),
    [page, setPage] = useState(0);
  const [sort, setSort] = useState("date"),
    [descending, setDescending] = useState(true);
  const rows = sales
    .flatMap((sale) =>
      sale.items.map((item, index) => ({
        key: `${sale.channel ?? "pos"}:${sale.id}:${index}`,
        source: { id: sale.id, channel: sale.channel ?? "pos" } as ReturnSourceLink,
        product: item.name || "Product unavailable",
        quantity: item.quantity,
        price: item.unitPrice ?? (item.quantity ? item.amount / item.quantity : 0),
        subtotal: item.amount,
        customer:
          sale.customerName ||
          (sale.customerId
            ? "Customer unavailable"
            : sale.channel === "wholesale"
              ? "Customer not recorded"
              : "Walk-in customer"),
        receipt: sale.number,
        date: sale.at,
        seller: sale.sellerName || "Employee not recorded",
      })),
    )
    .filter((row) =>
      `${row.product} ${row.customer} ${row.receipt} ${row.seller}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .sort((a, b) => {
      const key = sort as
        "product" | "quantity" | "price" | "subtotal" | "customer" | "receipt" | "date" | "seller";
      const left = a[key],
        right = b[key],
        comparison =
          typeof left === "number" && typeof right === "number"
            ? left - right
            : String(left).localeCompare(String(right));
      return descending ? -comparison : comparison;
    });
  const pages = Math.max(1, Math.ceil(rows.length / size)),
    current = Math.min(page, pages - 1);
  const columns = [
    ["product", "Product name"],
    ["quantity", "Quantity"],
    ["price", "Price"],
    ["subtotal", "Subtotal"],
    ["customer", "Customer"],
    ["receipt", "Receipt #"],
    ["date", "Date"],
    ["seller", "Sold by"],
  ] as const;
  return (
    <section className="bd-card space-y-4" aria-label="Sales Details">
      <div className="flex flex-wrap items-end gap-3 justify-between">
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
        <Field label="Search sales details">
          <input
            className={inputCls}
            type="search"
            placeholder="Product, customer, receipt or employee"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </Field>
      </div>
      <div className="bd-table-scroll">
        <table className="bd-table">
          <thead>
            <tr>
              {columns.map(([key, label]) => (
                <th
                  key={key}
                  aria-sort={sort === key ? (descending ? "descending" : "ascending") : "none"}
                >
                  <button
                    onClick={() => {
                      if (sort === key) setDescending(!descending);
                      else {
                        setSort(key);
                        setDescending(key === "date");
                      }
                      setPage(0);
                    }}
                  >
                    {label}
                    {sort === key ? (descending ? " ↓" : " ↑") : ""}
                  </button>
                </th>
              ))}
              {onReturn && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {rows.slice(current * size, (current + 1) * size).map((row) => (
              <tr key={row.key}>
                <td className="font-semibold">{row.product}</td>
                <td>{formatNumber(row.quantity)}</td>
                <td>{formatNumber(row.price)}</td>
                <td>{formatNumber(row.subtotal)}</td>
                <td>{row.customer}</td>
                <td>{row.receipt}</td>
                <td>{new Date(row.date).toLocaleString("en-GB", { timeZone: timezone })}</td>
                <td>{row.seller}</td>
                {onReturn && (
                  <td>
                    <button className={ghostBtn} onClick={() => onReturn(row.source)}>
                      View sale / returns
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="bd-empty">No matching sales details in this period.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Showing {rows.length ? current * size + 1 : 0} to{" "}
          {Math.min((current + 1) * size, rows.length)} of {rows.length} entries
        </span>
        <div className="flex items-center gap-2">
          <button
            className={ghostBtn}
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            Previous
          </button>
          <span>
            Page {current + 1} of {pages}
          </span>
          <button
            className={ghostBtn}
            disabled={current + 1 >= pages}
            onClick={() => setPage(current + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
