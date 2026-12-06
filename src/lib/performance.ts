/** Coarse route labels only: never collect business IDs, search terms or tokens. */
export function performanceRoute(path: string) {
  if (/^\/track\//.test(path)) return "/track/:id";
  return [
    "/",
    "/auth",
    "/pharmacy",
    "/admin",
    "/account",
    "/reset-password",
    "/set-password",
    "/api/cloudhike-auth",
    "/api/cloudhike-workspace",
    "/api/performance",
  ].includes(path)
    ? path
    : "/other";
}
export const performanceMetrics = [
  "LCP",
  "INP",
  "CLS",
  "TTFB",
  "FCP",
  "API",
  "API_ERROR",
  "CACHE_HIT_RATE",
] as const;
export type PerformanceSample = {
  name: (typeof performanceMetrics)[number];
  value: number;
  route: string;
  id?: string;
};
export function validPerformanceSample(value: unknown): value is PerformanceSample {
  if (!value || typeof value !== "object") return false;
  const v = value as PerformanceSample;
  return (
    Object.keys(v).every((k) => ["name", "value", "route", "id"].includes(k)) &&
    performanceMetrics.includes(v.name) &&
    (v.id === undefined || (typeof v.id === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(v.id))) &&
    Number.isFinite(v.value) &&
    v.value >= 0 &&
    v.value < 3600000 &&
    typeof v.route === "string" &&
    performanceRoute(v.route) === v.route
  );
}
