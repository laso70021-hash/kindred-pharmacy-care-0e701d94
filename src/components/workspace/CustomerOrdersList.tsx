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
}: {
  orders: WholesaleOrder[];
  hidden: boolean;
  onView: (id: string) => void;
  statusLabel: (order: WholesaleOrder) => string;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const term = search.trim().toLocaleLowerCase();
  const filtered = orders.filter((order) =>
    [
      order.order_number,
      order.buyer_name,
      order.buyer_location,
      order.delivery_address,
      order.branch_name,
      order.contact_name,
      order.contact_phone,
      order.buyer_phone,
      statusLabel(order),
    ].some((value) => value?.toLocaleLowerCase().includes(term)),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const shown = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  if (hidden) return null;

  return (
    <section aria-label="Customer order list" className="space-y-3">
      <label className="block text-sm font-semibold">
        Search customer orders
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
      <div className={`${cardCls} overflow-x-auto`}>
        {shown.length === 0 ? (
          <Empty>
            {orders.length ? "No customer orders match your search." : "No customer orders yet."}
          </Empty>
        ) : (
          <table className="w-full min-w-[800px] text-left text-sm">
            <caption className="sr-only">
              Customer orders with business location, contact and order status
            </caption>
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                {[
                  "Business name",
                  "Business location",
                  "Contact",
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
                  <td className="p-3 font-bold">{order.buyer_name}</td>
                  <td className="p-3">
                    <div>{order.buyer_location || order.delivery_address || "Not provided"}</div>
                    <div className="text-xs text-slate-500">{order.branch_name}</div>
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
        aria-label="Customer order pages"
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
