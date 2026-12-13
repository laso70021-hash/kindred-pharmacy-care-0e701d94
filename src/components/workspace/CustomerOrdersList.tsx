import { useState } from "react";
import type { WholesaleOrder } from "@/lib/pharmacy-service";
import { orderStages, salesOrderStage, type OrderStage } from "@/lib/sales-order-status";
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
  const [stage, setStage] = useState<OrderStage | "All orders">("All orders");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const term = search.trim().toLocaleLowerCase();
  const filtered = orders.filter(
    (order) =>
      [
        order.order_number,
        buyer ? order.supplier_name : order.buyer_name,
        order.buyer_location,
        order.buyer_address,
        order.buyer_city,
        order.buyer_email,
        order.supplier_address,
        order.supplier_city,
        order.supplier_email,
        order.delivery_address,
        order.branch_name,
        order.contact_name,
        order.contact_phone,
        order.buyer_phone,
        statusLabel(order),
      ].some((value) => value?.toLocaleLowerCase().includes(term)) &&
      (!status || order.status === status) &&
      (stage === "All orders" || salesOrderStage(order) === stage),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const shown = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  if (hidden) return null;

  return (
    <section aria-label={`${title} order list`} className="space-y-3">
      {!buyer && (
        <div role="group" aria-label="Sales order progress" className="flex flex-wrap gap-2">
          {(["All orders", ...orderStages] as const).map((name) => {
            const count =
              name === "All orders"
                ? orders.length
                : orders.filter((o) => salesOrderStage(o) === name).length;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={stage === name}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${stage === name ? "border-violet-700 bg-violet-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
                onClick={() => {
                  setStage(name);
                  setStatus("");
                  setSearch("");
                  setPage(0);
                }}
              >
                {name}
                <span
                  className={`rounded-full px-2 text-xs leading-5 tabular-nums ${stage === name ? "bg-white/20" : name === "New orders" && count ? "bg-red-100 text-red-800" : "bg-slate-100"}`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}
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
            setStage("All orders");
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
                  buyer ? "Supplier business" : "Customer business",
                  buyer ? "Receiving branch" : "Delivery location",
                  buyer ? "Supplier contact" : "Customer contact",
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
              {shown.map((order) => {
                const partnerAddress = buyer
                  ? [order.supplier_address, order.supplier_city].filter(Boolean).join(", ")
                  : [order.buyer_address, order.buyer_city].filter(Boolean).join(", ");
                const partnerContact = buyer
                  ? order.supplier_contact
                  : order.buyer_contact || order.contact_name;
                const partnerPhone = buyer
                  ? order.supplier_phone
                  : order.buyer_phone || order.contact_phone;
                const partnerEmail = buyer ? order.supplier_email : order.buyer_email;
                return (
                <tr key={order.id}>
                  <td className="p-3 font-bold">
                    {buyer ? order.supplier_name : order.buyer_name}
                    <div className="mt-1 max-w-xs text-xs font-normal text-slate-500">
                      {partnerAddress || "Business address not provided"}
                    </div>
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
                    <div>{partnerContact || (buyer ? order.supplier_name : order.buyer_name)}</div>
                    {partnerPhone ? (
                      <a
                        className="text-blue-700"
                        href={`tel:${partnerPhone}`}
                      >
                        {partnerPhone}
                      </a>
                    ) : (
                      <span className="text-slate-500">Not provided</span>
                    )}
                    {partnerEmail && <a className="block break-all text-xs text-blue-700" href={`mailto:${partnerEmail}`}>{partnerEmail}</a>}
                  </td>
                  <td className="p-3">
                    <div className="font-semibold">{order.order_number}</div>
                    <div className="text-xs text-slate-500">
                      {formatDateDeterministic(order.created_at)}
                    </div>
                  </td>
                  <td className="p-3">
                    {!buyer && salesOrderStage(order) === "New orders" && (
                      <span className="mr-2 inline-block rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">
                        New
                      </span>
                    )}
                    <span
                      className={`inline-block rounded-md px-2 py-1 text-xs font-semibold ${order.status === "completed" ? "bg-emerald-50 text-emerald-800" : ["cancelled", "rejected"].includes(order.status) ? "bg-slate-100 text-slate-700" : "bg-blue-50 text-blue-800"}`}
                    >
                      {statusLabel(order)}
                    </span>
                  </td>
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
              );})}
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
