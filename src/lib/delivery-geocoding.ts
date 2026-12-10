export type GeocodedDeliveryPoint = {
  coordinates: [number, number];
  name: string;
  precision: string;
};
// Temporary display-only geocoding. Never changes shipment GPS or stores provider results.
export async function geocodeDeliveryAddress(
  address: string,
  token: string,
  signal: AbortSignal,
): Promise<GeocodedDeliveryPoint | null> {
  const params = new URLSearchParams({
    q: address.trim(),
    autocomplete: "false",
    limit: "1",
    access_token: token,
  });
  const response = await fetch("https://api.mapbox.com/search/geocode/v6/forward?" + params, {
    signal,
  });
  if (!response.ok) throw Error("Address map lookup unavailable");
  const feature = (await response.json()).features?.[0],
    coordinates = feature?.geometry?.coordinates;
  if (
    !Array.isArray(coordinates) ||
    coordinates.length !== 2 ||
    !coordinates.every(Number.isFinite) ||
    Math.abs(coordinates[0]) > 180 ||
    Math.abs(coordinates[1]) > 90
  )
    return null;
  return {
    coordinates: coordinates as [number, number],
    name: String(feature.properties?.full_address ?? address),
    precision: String(feature.properties?.feature_type ?? "address"),
  };
}
