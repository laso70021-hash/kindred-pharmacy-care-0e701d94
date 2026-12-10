export type DeliveryMapLocation = {
  pickup_address?: string | null;
  dropoff_address?: string | null;
  status: string;
  pickup_lat?: number | null;
  pickup_lng?: number | null;
  dropoff_lat?: number | null;
  dropoff_lng?: number | null;
  rider_lat?: number | null;
  rider_lng?: number | null;
};
export type Point = { label: string; color: string; coordinates: [number, number] };
export function deliveryMapPoints(location: DeliveryMapLocation): Point[] {
  const candidates = [
    ["Pickup", "#2563eb", location.pickup_lat, location.pickup_lng],
    ["Destination", "#dc2626", location.dropoff_lat, location.dropoff_lng],
    ...(!["delivered", "cancelled", "returned", "failed"].includes(location.status)
      ? [["Courier", "#059669", location.rider_lat, location.rider_lng]]
      : []),
  ];
  return candidates.flatMap(([label, color, lat, lng]) =>
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
      ? [
          {
            label: String(label),
            color: String(color),
            coordinates: [lng, lat] as [number, number],
          },
        ]
      : [],
  );
}
