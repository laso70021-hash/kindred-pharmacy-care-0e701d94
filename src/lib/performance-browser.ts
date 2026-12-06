import { performanceRoute, type PerformanceSample } from "./performance";
let initialized = false;
let sampled = false;
export function reportPerformance(
  name: PerformanceSample["name"],
  value: number,
  id?: string,
  route?: string,
) {
  if (!sampled || !Number.isFinite(value)) return;
  const body = JSON.stringify({
    name,
    value,
    ...(id ? { id } : {}),
    route: route ?? performanceRoute(location.pathname),
  });
  try {
    navigator.sendBeacon("/api/performance", new Blob([body], { type: "application/json" }));
  } catch {
    /* Monitoring never interrupts a sale. */
  }
}
export async function startPerformanceMonitoring() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  const configured = Number(import.meta.env["VITE_PERFORMANCE_SAMPLE_RATE"] ?? "0.1");
  sampled =
    Math.random() < Math.min(1, Math.max(0, Number.isFinite(configured) ? configured : 0.1));
  if (!sampled) return;
  const documentRoute = performanceRoute(location.pathname);
  const vitals = await import("web-vitals");
  const send = ({
    name,
    value,
    id,
  }: {
    name: PerformanceSample["name"];
    value: number;
    id: string;
  }) => reportPerformance(name, value, id, documentRoute);
  // Only aggregate same-origin static resource cache observations; retain no URLs.
  let resources = 0,
    hits = 0;
  if (typeof PerformanceObserver !== "undefined") {
    try {
      new PerformanceObserver((list) => {
        for (const item of list.getEntries()) {
          const entry = item as PerformanceResourceTiming;
          if (
            !["script", "link", "img", "css"].includes(entry.initiatorType) ||
            new URL(entry.name).origin !== location.origin ||
            entry.decodedBodySize <= 0
          )
            continue;
          resources++;
          if (entry.transferSize === 0) hits++;
        }
      }).observe({ type: "resource", buffered: true });
    } catch {
      /* Resource timing is optional. */
    }
  }
  const cacheId = crypto.randomUUID();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && resources)
      reportPerformance("CACHE_HIT_RATE", hits / resources, cacheId, documentRoute);
  });
  vitals.onLCP(send);
  vitals.onINP(send);
  vitals.onCLS(send);
  vitals.onTTFB(send);
  vitals.onFCP(send);
}
