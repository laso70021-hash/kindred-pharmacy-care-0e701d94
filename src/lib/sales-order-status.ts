import type { WholesaleOrder } from "./pharmacy-service";

export const orderStages = [
  "New orders",
  "In progress",
  "Fulfilled",
  "Cancelled or rejected",
] as const;
export type OrderStage = (typeof orderStages)[number];

// Reading a notification does not process the order. Only workflow changes
// move a pharmacy request out of the supplier's new-order queue.
export function salesOrderStage(order: WholesaleOrder): OrderStage {
  switch (order.status) {
    case "completed":
      return "Fulfilled";
    case "cancelled":
    case "rejected":
      return "Cancelled or rejected";
    case "quote_requested":
    case "payment_submitted":
      if (order.buyer_pharmacy_id && order.order_origin !== "supplier") return "New orders";
  }
  return "In progress";
}
