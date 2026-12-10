import { useState } from "react";
import type { WholesaleOrder } from "@/lib/pharmacy-service";
import { formatDateDeterministic, formatNumber } from "@/lib/utils";
import { cardCls, Empty, ghostBtn, inputCls } from "./ws-ui";

const PAGE_SIZE = 10;

export function CustomerOrdersList({
  orders,
  hidden,
  onView,
  statusLabel,
  side = "supplier",
}: {
  side?: "supplier" | "buyer";
  orders: WholesaleOrder[];
  hidden: boolean;
  onView: (id: string) => void;
  statusLabel: (order: WholesaleOrder) => string;
}) {
  const buyer = side === "buyer";
  const title = buyer ? "Supplier" : "Customer";
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const term = search.trim().toLocaleLowerCase();
  const filtered = orders.filter(
    (order) =>
      [
        order.order_number,
        buyer ? order.supplier_name : order.buyer_name,
        order.buyer_location,
        order.delivery_address,
        order.branch_name,
        order.contact_name,
        order.contact_phone,
        order.buyer_phone,
        statusLabel(order),
      ].some((value) => value?.toLocaleLowerCase().includes(term)) &&
      (!status || order.status === status),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const shown = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  if (hidden) return null;

  return (
    <section aria-label={`${title} order list`} className="space-y-3">
      <label className="block text-sm font-semibold">
        Search {title.toLowerCase()} orders
        <input
          className={`${inputCls} mt-1`}
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
          placeholder="Business, location, contact or order number"
        />
      </label>
      <label className="block text-sm font-semibold">
        Status
        <select
          className={`${inputCls} mt-1 sm:max-w-xs`}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(0);
          }}
        >
          <option value="">All statuses</option>
          {[...new Set(orders.map((o) => o.status))].map((value) => (
            <option key={value} value={value}>
              {statusLabel(orders.find((o) => o.status === value)!)}
            </option>
          ))}
        </select>
      </label>
      <div className={`${cardCls} overflow-x-auto`}>
        {shown.length === 0 ? (
          <Empty>
            {orders.length
              ? `No ${title.toLowerCase()} orders match your filters.`
              : `No ${title.toLowerCase()} orders yet.`}
          </Empty>
        ) : (
          <table className="w-full min-w-[800px] text-left text-sm">
            <caption className="sr-only">
              {title} orders with branch, contact and order status
            </caption>
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                {[
                  buyer ? "Supplier" : "Business name",
                  buyer ? "Receiving branch" : "Business location",
                  buyer ? "Delivery contact" : "Contact",
                  "Order",
                  "Status",
                  "Total",
                  "Actions",
                ].map((label) => (
                  <th key={label} scope="col" className="p-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((order) => (
                <tr key={order.id}>
                  <td className="p-3 font-bold">
                    {buyer ? order.supplier_name : order.buyer_name}
                  </td>
                  <td className="p-3">
                    <div>
                      {buyer
                        ? order.branch_name || "Assigned branch"
                        : order.buyer_location || order.delivery_address || "Not provided"}
                    </div>
                    <div className="text-xs text-slate-500">
                      {buyer ? order.delivery_address : order.branch_name}
                    </div>
                  </td>
                  <td className="p-3">
                    <div>{order.contact_name || order.buyer_name}</div>
                    {order.contact_phone || order.buyer_phone ? (
                      <a
                        className="text-blue-700"
                        href={`tel:${order.contact_phone || order.buyer_phone}`}
                      >
                        {order.contact_phone || order.buyer_phone}
                      </a>
                    ) : (
                      <span className="text-slate-500">Not provided</span>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="font-semibold">{order.order_number}</div>
                    <div className="text-xs text-slate-500">
                      {formatDateDeterministic(order.created_at)}
                    </div>
                  </td>
                  <td className="p-3">{statusLabel(order)}</td>
                  <td className="p-3 whitespace-nowrap">TZS {formatNumber(order.total_amount)}</td>
                  <td className="p-3">
                    <button
                      className={ghostBtn}
                      aria-label={`View order ${order.order_number}`}
                      onClick={() => onView(order.id)}
                    >
                      View order
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <nav
        aria-label={`${title} order pages`}
        className="flex flex-wrap items-center justify-between gap-3 text-sm"
      >
        <span>
          {filtered.length} orders · Page {currentPage + 1} of {pages}
        </span>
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
            disabled={currentPage + 1 >= pages}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </button>
        </div>
      </nav>
    </section>
  );
}
