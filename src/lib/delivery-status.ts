export const DELIVERY_LABELS: Record<string, string> = {
  pending: "Order placed / pending",
  in_process: "Order placed / pending",
  pickup: "Ready for pickup",
  accepted: "Carrier assigned",
  ready_for_pickup: "Label created / ready for pickup",
  picked_up: "Picked up / accepted",
  in_transit: "In transit",
  local_facility: "Arrived at local facility",
  arrived: "Out for delivery",
  delivered: "Delivered",
  delivery_attempted: "Delivery attempted",
  failed: "Delivery failed",
  delayed: "Delayed / exception",
  returning: "Returning to sender",
  returned: "Returned to sender",
  cancelled: "Cancelled",
};
export const DELIVERY_STAGES = [
  ["pending", "Order received"],
  ["ready_for_pickup", "Ready for pickup"],
  ["picked_up", "Picked up"],
  ["in_transit", "In transit"],
  ["local_facility", "Local facility"],
  ["arrived", "Out for delivery"],
  ["delivered", "Delivered"],
] as const;
export const DELIVERY_EXCEPTIONS = [
  "delivery_attempted",
  "failed",
  "delayed",
  "returning",
  "returned",
  "cancelled",
];
export function externalShipmentOptions(status: string, carrierStatus?: string | null): string[] {
  const effective = carrierStatus === "delayed" ? status : carrierStatus || status;
  const next: Record<string, string[]> = {
    pending: ["ready_for_pickup", "picked_up", "in_transit", "delayed"],
    in_process: ["ready_for_pickup", "picked_up", "in_transit", "delayed"],
    accepted: ["ready_for_pickup", "picked_up", "in_transit", "delayed"],
    pickup: ["ready_for_pickup", "picked_up", "in_transit", "delayed"],
    ready_for_pickup: ["picked_up", "in_transit", "delayed"],
    picked_up: ["in_transit", "delayed"],
    in_transit: [
      "local_facility",
      "arrived",
      "delivered",
      "delayed",
      "delivery_attempted",
      "failed",
    ],
    local_facility: ["arrived", "delivered", "delayed", "delivery_attempted", "failed"],
    arrived: ["delivered", "delivery_attempted", "failed", "delayed"],
    delivery_attempted: ["arrived", "in_transit", "delayed", "failed", "returning"],
    failed: ["returning"],
    returning: ["returned"],
  };
  return [
    ...new Set([...(carrierStatus === "delayed" ? [status] : []), ...(next[effective] ?? [])]),
  ].filter((s) => s !== carrierStatus);
}
export function deliveryProgress(status: string, carrierStatus?: string | null) {
  const shown = carrierStatus || status;
  if (DELIVERY_EXCEPTIONS.includes(shown)) return -1;
  const normalized =
    shown === "in_process" || shown === "accepted"
      ? "pending"
      : shown === "pickup"
        ? "ready_for_pickup"
        : shown;
  return DELIVERY_STAGES.findIndex(([s]) => s === normalized);
}
