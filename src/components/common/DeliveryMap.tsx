import { useEffect, useMemo, useRef, useState } from "react";
import { loadMapbox, type MapboxMap, type MapboxMarker } from "@/lib/mapbox-loader";

import { deliveryMapPoints, type DeliveryMapLocation } from "@/lib/delivery-map";
import { geocodeDeliveryAddress, type GeocodedDeliveryPoint } from "@/lib/delivery-geocoding";
const EMPTY_ROUTE: [number, number][] = [];
export function DeliveryMap({
  location,
  vehicle,
  routePoints = EMPTY_ROUTE,
}: {
  location: DeliveryMapLocation;
  vehicle?: string | null;
  routePoints?: [number, number][];
}) {
  const container = useRef<HTMLDivElement>(null),
    markers = useRef<MapboxMarker[]>([]),
    fitted = useRef(false);
  const [map, setMap] = useState<MapboxMap | null>(null),
    [failed, setFailed] = useState(false);
  const [remaining, setRemaining] = useState<[number, number][]>([]),
    [routeUnavailable, setRouteUnavailable] = useState(false);
  const latestCoordinates = useRef<[number, number][]>([]);
  const token = import.meta.env["VITE_MAPBOX_PUBLIC_TOKEN"] as string | undefined;
  const validToken = !!token?.startsWith("pk.");
  const [geocoded, setGeocoded] = useState<{
    pickup?: GeocodedDeliveryPoint;
    destination?: GeocodedDeliveryPoint;
  }>({});
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setGeocoded((previous) => (Object.keys(previous).length ? {} : previous));
    if (!validToken) return () => controller.abort();
    const located = deliveryMapPoints({
      status: "delivered",
      pickup_lat: location.pickup_lat ?? null,
      pickup_lng: location.pickup_lng ?? null,
      dropoff_lat: location.dropoff_lat ?? null,
      dropoff_lng: location.dropoff_lng ?? null,
    });
    void Promise.allSettled(
      (["pickup", "destination"] as const).map(async (key) => {
        const address = key === "pickup" ? location.pickup_address : location.dropoff_address;
        if (
          !address?.trim() ||
          located.some((p) => p.label === (key === "pickup" ? "Pickup" : "Destination"))
        )
          return null;
        const point = await geocodeDeliveryAddress(address, token!, controller.signal);
        return point ? { key, point } : null;
      }),
    ).then((results) => {
      if (active)
        setGeocoded((previous) => {
          const resolved = Object.fromEntries(
            results.flatMap((r) =>
              r.status === "fulfilled" && r.value ? [[r.value.key, r.value.point]] : [],
            ),
          );
          return Object.keys(resolved).length || Object.keys(previous).length ? resolved : previous;
        });
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    location.pickup_address,
    location.dropoff_address,
    location.pickup_lat,
    location.pickup_lng,
    location.dropoff_lat,
    location.dropoff_lng,
    validToken,
    token,
  ]);
  const points = useMemo(() => {
    const actual = deliveryMapPoints(location);
    if (!actual.some((p) => p.label === "Pickup") && geocoded.pickup)
      actual.push({ label: "Pickup", color: "#087b56", coordinates: geocoded.pickup.coordinates });
    if (!actual.some((p) => p.label === "Destination") && geocoded.destination)
      actual.push({
        label: "Destination",
        color: "#192b24",
        coordinates: geocoded.destination.coordinates,
      });
    return actual;
  }, [location, geocoded]);
  const recorded = useMemo(
    () =>
      routePoints.filter(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every(Number.isFinite) &&
          Math.abs(p[0]) <= 180 &&
          Math.abs(p[1]) <= 90,
      ),
    [routePoints],
  );
  const hasCoordinates = points.length > 0 || recorded.length > 1;
  latestCoordinates.current = [...points.map((p) => p.coordinates), ...recorded, ...remaining];
  const estimated = recorded.length < 2;
  useEffect(() => {
    const rider = points.find((p) => p.label === (estimated ? "Pickup" : "Courier")),
      destination = points.find((p) => p.label === "Destination");
    setRemaining([]);
    setRouteUnavailable(false);
    if (!rider || !destination || !validToken) {
      setRemaining([]);
      return;
    }
    const abort = new AbortController();
    let active = true;
    setRouteUnavailable(false);
    const url = `https://api.mapbox.com/directions/v5/mapbox/${vehicle === "bicycle" ? "cycling" : "driving"}/${rider.coordinates.join(",")};${destination.coordinates.join(",")}?geometries=geojson&overview=full&access_token=${encodeURIComponent(token!)}`;
    void fetch(url, { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw Error("Route unavailable");
        const result = await r.json();
        const coordinates = result.routes?.[0]?.geometry?.coordinates;
        if (
          !Array.isArray(coordinates) ||
          coordinates.length < 2 ||
          !coordinates.every(
            (p: unknown) =>
              Array.isArray(p) &&
              p.length === 2 &&
              p.every(Number.isFinite) &&
              Math.abs(p[0]) <= 180 &&
              Math.abs(p[1]) <= 90,
          )
        )
          throw Error("Route unavailable");
        if (active) setRemaining(coordinates);
      })
      .catch(() => {
        if (active) {
          setRemaining([]);
          setRouteUnavailable(true);
        }
      });
    return () => {
      active = false;
      abort.abort();
    };
  }, [points, validToken, token, vehicle, estimated]);
  useEffect(() => {
    if (!map) return;
    let active = true;
    const draw = () => {
      if (
        !active ||
        !map.addSource ||
        !map.getSource ||
        !map.addLayer ||
        !map.getLayer ||
        map.isStyleLoaded?.() === false
      )
        return;
      const safe = recorded;
      for (const [id, coordinates, dashed] of [
        ["completed", safe, false],
        ["remaining", remaining, true],
      ] as const) {
        const data = {
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: coordinates.length > 1 ? coordinates : [] },
        };
        const source = map.getSource("delivery-" + id);
        if (source) source.setData(data);
        else map.addSource("delivery-" + id, { type: "geojson", data });
        if (!map.getLayer("delivery-" + id))
          map.addLayer({
            id: "delivery-" + id,
            type: "line",
            source: "delivery-" + id,
            layout: { "line-join": "round", "line-cap": "round" },
            paint: {
              "line-color": dashed && !estimated ? "#738d80" : "#087b56",
              "line-width": 4,
              ...(dashed ? { "line-dasharray": [2, 2] } : {}),
            },
          });
      }
    };
    draw();
    map.on("load", draw);
    return () => {
      active = false;
      map.off?.("load", draw);
    };
  }, [map, recorded, remaining, estimated]);
  useEffect(() => {
    if (!container.current || !validToken) {
      setMap(null);
      return;
    }
    let disposed = false,
      instance: MapboxMap | undefined;
    setFailed(false);
    fitted.current = false;
    void loadMapbox()
      .then((mapbox) => {
        if (disposed || !container.current) return;
        try {
          instance = new mapbox.Map({
            container: container.current,
            accessToken: token!,
            style: "mapbox://styles/mapbox/streets-v12",
            center: [0, 0],
            zoom: 1,
          });
          instance.addControl(new mapbox.NavigationControl(), "top-right");
          instance.on("error", () => {
            if (!disposed) setFailed(true);
          });
          setMap(instance);
        } catch {
          if (!disposed) setFailed(true);
        }
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      markers.current.forEach((m) => m.remove());
      markers.current = [];
      instance?.remove();
    };
  }, [validToken, token]);
  useEffect(() => {
    if (!map) return;
    let disposed = false;
    void loadMapbox()
      .then((mapbox) => {
        if (disposed) return;
        markers.current.forEach((m) => m.remove());
        markers.current = points.map((point) => {
          let element: HTMLElement | undefined;
          if (point.label === "Courier") {
            element = document.createElement("div");
            element.className = "dt-vehicle-marker";
            element.textContent =
              vehicle === "motorcycle"
                ? "MOTO"
                : vehicle === "bicycle"
                  ? "BIKE"
                  : vehicle === "truck"
                    ? "TRUCK"
                    : vehicle === "car"
                      ? "CAR"
                      : vehicle === "van"
                        ? "VAN"
                        : "RIDER";
          }
          const marker = new mapbox.Marker(element ? { element } : { color: point.color })
            .setLngLat(point.coordinates)
            .addTo(map);
          marker.getElement().setAttribute("aria-label", point.label);
          marker.getElement().setAttribute("title", point.label);
          return marker;
        });
        if (!fitted.current && (points.length || recorded.length)) {
          const bounds = new mapbox.LngLatBounds();
          points.forEach((p) => bounds.extend(p.coordinates));
          recorded.forEach((coordinates) => bounds.extend(coordinates));
          map.fitBounds(bounds, { padding: 40, maxZoom: 14, duration: 0 });
          fitted.current = true;
        }
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
    };
  }, [map, points, vehicle, recorded]);
  useEffect(() => {
    if (!map || !estimated || remaining.length < 2) return;
    let active = true;
    void loadMapbox().then((api) => {
      if (!active) return;
      const bounds = new api.LngLatBounds();
      latestCoordinates.current.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, { padding: 40, maxZoom: 14, duration: 0 });
    });
    return () => {
      active = false;
    };
  }, [map, estimated, remaining]);
  useEffect(() => {
    if (!map) return;
    const center = () => {
      if (!latestCoordinates.current.length) return;
      void loadMapbox().then((api) => {
        const bounds = new api.LngLatBounds();
        latestCoordinates.current.forEach((p) => bounds.extend(p));
        map.fitBounds(bounds, { padding: 40, maxZoom: 14, duration: 0 });
      });
    };
    map.on("resize", center);
    return () => map.off?.("resize", center);
  }, [map]);
  return (
    <section aria-label="Delivery map" className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">Delivery map</h2>
      {!validToken ? (
        <p className="text-xs text-slate-500">
          The delivery map is not configured. Delivery status updates remain available.
        </p>
      ) : (
        <>
          <div
            ref={container}
            className="h-72 w-full rounded-xl overflow-hidden border border-slate-200"
            aria-label="Pickup, destination and courier map"
          />
          <button
            type="button"
            className="dt-center-map"
            onClick={() => {
              void loadMapbox().then((api) => {
                if (!map || !latestCoordinates.current.length) return;
                const bounds = new api.LngLatBounds();
                latestCoordinates.current.forEach((coordinates) => bounds.extend(coordinates));
                map.fitBounds(bounds, { padding: 40, maxZoom: 14, duration: 500 });
              });
            }}
          >
            Center map
          </button>
          {!hasCoordinates && (
            <p className="dt-map-note">
              Showing the regional map. Shipment locations will appear when available.
            </p>
          )}
          {remaining.length > 1 && estimated && (
            <p className="dt-map-note" role="status">
              Estimated route
            </p>
          )}
          {routeUnavailable && (
            <p role="status" className="dt-map-note text-xs text-slate-500">
              Road route unavailable. Shipment locations remain visible.
            </p>
          )}
          {failed && (
            <p role="status" className="dt-map-note text-xs text-slate-500">
              The map is temporarily unavailable. Delivery status updates remain available.
            </p>
          )}
          <ul className="flex flex-wrap gap-3 text-xs text-slate-600">
            {points.map((p) => (
              <li key={p.label} className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                {p.label}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
