import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DeliveryMap } from "@/components/common/DeliveryMap";
import { deliveryMapPoints } from "@/lib/delivery-map";
const api = vi.hoisted(() => ({ maps: [] as any[], markers: [] as any[] }));
vi.mock("@/lib/mapbox-loader", () => ({
  loadMapbox: async () => ({
    Map: class {
      sources: Record<string, { setData: ReturnType<typeof vi.fn> }> = {};
      getSource = (id: string) => this.sources[id];
      addSource = vi.fn((id: string) => {
        this.sources[id] = { setData: vi.fn() };
      });
      getLayer = () => undefined;
      addLayer = vi.fn();
      isStyleLoaded = () => true;
      remove = vi.fn();
      fitBounds = vi.fn();
      addControl = vi.fn();
      on = vi.fn();
      constructor() {
        api.maps.push(this);
      }
    },
    Marker: class {
      element: HTMLElement;
      remove = vi.fn();
      setLngLat = vi.fn().mockReturnThis();
      addTo = vi.fn().mockReturnThis();
      getElement = () => this.element;
      constructor(options: { element?: HTMLElement }) {
        this.element = options.element ?? document.createElement("div");
        api.markers.push(this);
      }
    },
    NavigationControl: class {},
    LngLatBounds: class {
      extend = vi.fn().mockReturnThis();
    },
  }),
}));
beforeEach(() => {
  api.maps.length = 0;
  api.markers.length = 0;
  vi.stubEnv("VITE_MAPBOX_PUBLIC_TOKEN", "pk.test");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("draws recorded GPS in green and a real road route dashed, then hides the rider on delivery", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({
        routes: [
          {
            geometry: {
              coordinates: [
                [39, -6],
                [39.1, -6.1],
              ],
            },
          },
        ],
      }),
    })),
  );
  const route: [number, number][] = [
    [38.9, -5.9],
    [39, -6],
  ];
  const location = {
    status: "in_transit",
    pickup_lat: -5.9,
    pickup_lng: 38.9,
    rider_lat: -6,
    rider_lng: 39,
    dropoff_lat: -6.1,
    dropoff_lng: 39.1,
  };
  const view = render(<DeliveryMap location={location} vehicle="motorcycle" routePoints={route} />);
  await waitFor(() =>
    expect([
      ...(api.maps[0]?.addSource.mock.calls ?? [])
        .filter((call: any[]) => call[0] === "delivery-remaining")
        .map((call: any[]) => call[1].data),
      ...(api.maps[0]?.sources["delivery-remaining"]?.setData.mock.calls ?? []).map(
        (call: any[]) => call[0],
      ),
    ]).toContainEqual(
      expect.objectContaining({
        geometry: expect.objectContaining({
          coordinates: [
            [39, -6],
            [39.1, -6.1],
          ],
        }),
      }),
    ),
  );
  expect(api.maps[0].addLayer).toHaveBeenCalledWith(
    expect.objectContaining({
      id: "delivery-completed",
      paint: expect.objectContaining({ "line-color": "#087b56" }),
    }),
  );
  expect(api.maps[0].addLayer).toHaveBeenCalledWith(
    expect.objectContaining({
      id: "delivery-remaining",
      paint: expect.objectContaining({ "line-dasharray": [2, 2] }),
    }),
  );
  expect(
    api.markers.find((m) => m.getElement().title === "Courier").getElement(),
  ).toHaveTextContent("MOTO");
  view.rerender(
    <DeliveryMap
      location={{ ...location, status: "delivered" }}
      vehicle="motorcycle"
      routePoints={route}
    />,
  );
  await waitFor(() =>
    expect(api.markers.at(-1).getElement().getAttribute("title")).not.toBe("Courier"),
  );
  expect(api.maps).toHaveLength(1);
});
it("rejects missing/invalid coordinates and hides courier positions after closure", () => {
  expect(deliveryMapPoints({ status: "in_transit", rider_lat: 0, rider_lng: 0 })).toHaveLength(1);
  expect(deliveryMapPoints({ status: "in_transit", rider_lat: 91, rider_lng: 30 })).toHaveLength(0);
  expect(deliveryMapPoints({ status: "in_transit", rider_lat: NaN, rider_lng: 30 })).toHaveLength(
    0,
  );
  expect(deliveryMapPoints({ status: "delivered", rider_lat: -6, rider_lng: 39 })).toHaveLength(0);
});
it("waits for real coordinates and never uses a secret token in the browser", () => {
  const view = render(<DeliveryMap location={{ status: "in_transit" }} />);
  expect(screen.getByText(/Showing the regional map/)).toBeVisible();
  vi.stubEnv("VITE_MAPBOX_PUBLIC_TOKEN", "sk.invalid");
  view.rerender(<DeliveryMap location={{ status: "in_transit", rider_lat: -6, rider_lng: 39 }} />);
  expect(screen.getByText(/map is not configured/)).toBeVisible();
  expect(api.maps).toHaveLength(0);
});
it("shows the Mapbox basemap and resolves saved address text without inventing rider GPS", async () => {
  const fetcher = vi.fn(async (input: string) => ({
    ok: true,
    json: async () => ({
      routes: [
        {
          geometry: {
            coordinates: [
              [39.1, -5.1],
              [36, -4],
              [32.9, -2.5],
            ],
          },
        },
      ],
      features: [
        {
          geometry: { coordinates: input.includes("Tanga") ? [39.1, -5.1] : [32.9, -2.5] },
          properties: { feature_type: "place" },
        },
      ],
    }),
  }));
  vi.stubGlobal("fetch", fetcher);
  render(
    <DeliveryMap
      location={{ status: "delivered", pickup_address: "Tanga", dropoff_address: "Mwanza" }}
    />,
  );
  await waitFor(() => expect(api.markers).toHaveLength(2));
  expect(api.maps).toHaveLength(1);
  expect(api.markers.map((m) => m.getElement().title)).toEqual(["Pickup", "Destination"]);
  await waitFor(() => expect(screen.getByText("Estimated route")).toBeVisible());
  expect(
    fetcher.mock.calls.some(([url]) =>
      String(url).includes("/directions/v5/mapbox/driving/39.1,-5.1;32.9,-2.5"),
    ),
  ).toBe(true);
});
it("updates courier markers without recreating the map and removes it on unmount", async () => {
  const view = render(
    <DeliveryMap
      location={{
        status: "in_transit",
        rider_lat: -6,
        rider_lng: 39,
        dropoff_lat: -6.2,
        dropoff_lng: 39.2,
      }}
    />,
  );
  await waitFor(() => expect(api.markers).toHaveLength(2));
  const map = api.maps[0];
  view.rerender(
    <DeliveryMap
      location={{
        status: "in_transit",
        rider_lat: -6.1,
        rider_lng: 39.1,
        dropoff_lat: -6.2,
        dropoff_lng: 39.2,
      }}
    />,
  );
  await waitFor(() => expect(api.markers).toHaveLength(4));
  expect(api.maps).toHaveLength(1);
  expect(api.markers[0].remove).toHaveBeenCalledOnce();
  expect(api.markers[3].setLngLat).toHaveBeenCalledWith([39.1, -6.1]);
  expect(map.fitBounds).toHaveBeenCalledOnce();
  view.unmount();
  expect(map.remove).toHaveBeenCalledOnce();
});

it.each([
  [
    [36.8, -1.3],
    [39.7, -4.0],
  ],
  [
    [-0.12, 51.5],
    [2.35, 48.85],
  ],
] as const)(
  "requests the shipment's own route for endpoints %j to %j",
  async (origin, destination) => {
    const fetcher = vi.fn(async (_input: string) => ({
      ok: true,
      json: async () => ({ routes: [{ geometry: { coordinates: [origin, destination] } }] }),
    }));
    vi.stubGlobal("fetch", fetcher);
    render(
      <DeliveryMap
        location={{
          status: "delivered",
          pickup_lng: origin[0],
          pickup_lat: origin[1],
          dropoff_lng: destination[0],
          dropoff_lat: destination[1],
        }}
      />,
    );
    await waitFor(() => expect(screen.getByText("Estimated route")).toBeVisible());
    expect(fetcher.mock.calls).toHaveLength(1);
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toContain(
      `${origin.join(",")};${destination.join(",")}`,
    );
  },
);
it("does not invent a line when road directions are unavailable", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => ({ routes: [] }) })),
  );
  render(
    <DeliveryMap
      location={{
        status: "delivered",
        pickup_lng: 10,
        pickup_lat: 20,
        dropoff_lng: 30,
        dropoff_lat: 40,
      }}
    />,
  );
  await waitFor(() => expect(screen.getByText(/Road route unavailable/)).toBeVisible());
  expect(screen.queryByText("Estimated route")).toBeNull();
  for (const call of api.maps[0].addSource.mock.calls)
    expect(call[1].data.geometry.coordinates).toEqual([]);
});
