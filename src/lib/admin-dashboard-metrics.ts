import { filterByRange, formatDayKey, recordDayKey, type DateRange } from "./date-range";

export interface RecordedSubscription {
  id: string;
  amount: number;
  confirmedAt: string;
}
export interface RecordedAIRequest {
  id: string;
  createdAt: string;
}
export function subscriptionRevenue(records: RecordedSubscription[], range: DateRange | null) {
  return filterByRange(records, (r) => r.confirmedAt, range).reduce(
    (sum, row) => sum + row.amount,
    0,
  );
}
export function recordedAIRequests(records: RecordedAIRequest[], range: DateRange | null) {
  return filterByRange(records, (r) => r.createdAt, range).length;
}
export function recordedOCRDocuments(records: RecordedAIRequest[], range: DateRange | null) {
  return new Set(filterByRange(records, (row) => row.createdAt, range).map((row) => row.id)).size;
}
export function confirmedRevenueTrend(records: RecordedSubscription[], range: DateRange | null) {
  const days = new Map<string, number>();
  for (const row of filterByRange(records, (r) => r.confirmedAt, range)) {
    const day = recordDayKey(row.confirmedAt);
    if (day) days.set(day, (days.get(day) ?? 0) + row.amount);
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, revenue]) => ({ date: formatDayKey(day).slice(0, 6), revenue }));
}
export function businessPlanDistribution(
  businesses: { plan: string; subscription_status?: string }[],
) {
  const counts = new Map<string, number>();
  for (const business of businesses) {
    const name =
      business.subscription_status === "trial" ? "Trial" : business.plan.trim() || "Unassigned";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const colors = ["#3B82F6", "#8B5CF6", "#10B981", "#F59E0B", "#64748B", "#EC4899"];
  return [...counts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value], i) => ({ name, value, color: colors[i % colors.length]! }));
}
