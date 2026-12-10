type Coordinates = [number, number];
export interface MapboxMap {
  addControl(control: unknown, position: string): void;
  on(event: string, callback: () => void): void;
  off?(event: string, callback: () => void): void;
  fitBounds(bounds: unknown, options: { padding: number; maxZoom: number; duration: number }): void;
  remove(): void;
  isStyleLoaded?(): boolean;
  getSource?(id: string): { setData(data: unknown): void } | undefined;
  addSource?(id: string, source: unknown): void;
  getLayer?(id: string): unknown;
  addLayer?(layer: unknown): void;
}
export interface MapboxMarker {
  setLngLat(coordinates: Coordinates): MapboxMarker;
  addTo(map: MapboxMap): MapboxMarker;
  getElement(): HTMLElement;
  remove(): void;
}
export interface MapboxApi {
  Map: new (options: {
    container: HTMLElement;
    accessToken: string;
    style: string;
    center: Coordinates;
    zoom: number;
  }) => MapboxMap;
  Marker: new (options: { color?: string; element?: HTMLElement }) => MapboxMarker;
  NavigationControl: new () => unknown;
  LngLatBounds: new () => { extend(coordinates: Coordinates): unknown };
}
let pending: Promise<MapboxApi> | undefined;
const base = "https://api.mapbox.com/mapbox-gl-js/v3.36.0";
export function loadMapbox(): Promise<MapboxApi> {
  const loaded = () => (window as Window & { mapboxgl?: MapboxApi }).mapboxgl;
  if (loaded()) return Promise.resolve(loaded()!);
  if (pending) return pending;
  pending = new Promise<MapboxApi>((resolve, reject) => {
    if (!document.getElementById("afyadawa-mapbox-css")) {
      const css = document.createElement("link");
      css.id = "afyadawa-mapbox-css";
      css.rel = "stylesheet";
      css.href = base + "/mapbox-gl.css";
      document.head.appendChild(css);
    }
    const script = document.createElement("script");
    script.src = base + "/mapbox-gl.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    const timeout = setTimeout(() => fail(), 30000);
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error("Mapbox map library is unavailable"));
    };
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timeout);
      const sdk = loaded();
      if (sdk?.Map) resolve(sdk);
      else fail();
    };
    document.head.appendChild(script);
  }).catch((e) => {
    pending = undefined;
    throw e;
  });
  return pending;
}
