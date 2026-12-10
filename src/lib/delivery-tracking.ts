import { DELIVERY_STAGES, deliveryProgress } from "./delivery-status";
export type TrackingShipment = {
  id: string;
  tracking_number: string;
  status: string;
  carrier_status?: string | null;
  pickup_address: string | null;
  dropoff_address: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  rider_lat: number | null;
  rider_lng: number | null;
  rider_seen_at: string | null;
  created_at: string;
  updated_at?: string;
  delivered_at: string | null;
  estimated_arrival_at: string | null;
  vehicle_kind: string | null;
  stages: Record<string, string | null>;
  route_points: [number, number][];
};
export type TrackingDetails = {
  is_assigned_rider?: boolean;
  pickup_arrived_at?: string | null;
  vehicle_registration?: string | null;
  rider: {
    name: string | null;
    avatar_url: string | null;
    phone: string | null;
    verified_at: string | null;
    verification: string;
  } | null;
  can_message: boolean;
  can_rate: boolean;
  interactions: {
    id: string;
    kind: string;
    body: string;
    rating: number | null;
    mine: boolean;
    created_at: string;
  }[];
};
export function trackingStages(s: TrackingShipment) {
  const index = trackingProgress(s);
  return DELIVERY_STAGES.map(([key, label], i) => ({
    key,
    label,
    done: index >= i,
    at:
      s.stages?.[key] ??
      (key === "pending" ? s.created_at : key === "delivered" ? s.delivered_at : null),
  }));
}
export function trackingDate(value: string | null | undefined) {
  return value && !Number.isNaN(Date.parse(value))
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Dar_es_Salaam",
      }).format(new Date(value))
    : null;
}
export function trackingProgress(s: TrackingShipment) {
  const current = deliveryProgress(s.status, s.carrier_status);
  if (current >= 0) return current;
  return Math.max(
    deliveryProgress(s.status),
    ...DELIVERY_STAGES.map(([key], i) => (s.stages?.[key] ? i : -1)),
  );
}
export function verifiedRiderPhone(details: TrackingDetails | undefined) {
  const r = details?.rider;
  return r?.verified_at && /^\+[1-9]\d{7,14}$/.test(r.phone ?? "") ? r.phone : null;
}
