/** Calculations are performed outside the language model. Amounts are TZS. */
export type DailyRevenue = { date: string; revenue: number };
export const tzDay = (date: string | Date) =>
  new Date(new Date(date).getTime() + 3 * 3600000).toISOString().slice(0, 10);
const round = (n: number) => Math.round(n * 100) / 100;

export function forecastRevenue(
  days: DailyRevenue[],
  historyStart: string,
  now = new Date(),
  horizon = 7,
) {
  const availableDays = Math.floor(
    (new Date(tzDay(now)).getTime() - new Date(historyStart).getTime()) / 86400000,
  );
  if (availableDays < 28)
    return {
      available: false as const,
      reason: "At least 28 complete days of recorded history are required.",
      historicalDays: availableDays,
    };
  const values: number[] = [];
  const byDay = new Map(days.map((d) => [d.date, d.revenue]));
  for (let i = 28; i > 0; i--) {
    const key = new Date(new Date(tzDay(now)).getTime() - i * 86400000).toISOString().slice(0, 10);
    values.push(byDay.get(key) || 0);
  }
  const mean = values.reduce((s, n) => s + n, 0) / values.length;
  const sd = Math.sqrt(values.reduce((s, n) => s + (n - mean) ** 2, 0) / (values.length - 1));
  return {
    available: true as const,
    horizonDays: horizon,
    historicalDays: 28,
    expected: round(mean * horizon),
    lower: round(Math.max(0, mean * horizon - 1.96 * sd * Math.sqrt(horizon))),
    upper: round(mean * horizon + 1.96 * sd * Math.sqrt(horizon)),
    method:
      "28-day daily mean, approximate 95% variability interval; assumes unchanged demand and complete recording. Zero-sale days are counted. Excludes today. Not a guarantee.",
  };
}

export function inventoryRisks(
  products: { id: string; name: string; min_stock_level: number }[],
  batches: { product_id: string; quantity: number; expiry_date: string }[],
  units: Record<string, number>,
  historyDays: number,
  now = new Date(),
) {
  const today = tzDay(now);
  return products
    .map((p) => {
      const rows = batches.filter((b) => b.product_id === p.id && b.quantity > 0);
      const stock = rows.filter((b) => b.expiry_date >= today).reduce((s, b) => s + b.quantity, 0);
      const sold = units[p.id] ?? 0;
      const daily = historyDays >= 28 ? sold / historyDays : null;
      return {
        product: p.name,
        productId: p.id,
        usableStock: stock,
        lowStock: stock <= p.min_stock_level,
        expiredUnits: rows.filter((b) => b.expiry_date < today).reduce((s, b) => s + b.quantity, 0),
        expiresWithin90Days: rows
          .filter(
            (b) =>
              b.expiry_date >= today &&
              new Date(b.expiry_date).getTime() <= new Date(today).getTime() + 90 * 86400000,
          )
          .reduce((s, b) => s + b.quantity, 0),
        daysUntilStockout: daily && daily > 0 ? Math.floor(stock / daily) : null,
        suggested30DayUnits:
          daily === null
            ? null
            : Math.max(p.min_stock_level - stock, Math.ceil(daily * 30) - stock, 0),
        noRecordedSales: historyDays >= 28 && sold === 0 && stock > 0,
      };
    })
    .filter(
      (p) =>
        p.lowStock ||
        p.expiredUnits ||
        p.expiresWithin90Days ||
        p.noRecordedSales ||
        (p.daysUntilStockout !== null && p.daysUntilStockout < 30),
    );
}

export function calculateScenario(
  operation: "sum" | "difference" | "multiply" | "percentage",
  values: number[],
) {
  if (
    values.length < 1 ||
    values.length > 100 ||
    values.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e12)
  )
    throw new Error("Invalid calculation values.");
  if (operation !== "sum" && values.length !== 2)
    throw new Error("This operation needs exactly two values.");
  if (operation === "percentage" && values[1] === 0) throw new Error("Cannot divide by zero.");
  return round(
    operation === "sum"
      ? values.reduce((s, n) => s + n, 0)
      : operation === "difference"
        ? values[0]! - values[1]!
        : operation === "multiply"
          ? values[0]! * values[1]!
          : (values[0]! / values[1]!) * 100,
  );
}

export type CovloInsight = {
  daily: DailyRevenue[];
  forecast: ReturnType<typeof forecastRevenue> | null;
  complete: boolean;
};
export type CovloEvent =
  | { type: "start"; threadId: string; model: string }
  | { type: "insights"; data: CovloInsight }
  | { type: "text"; text: string }
  | { type: "tool"; name: string }
  | { type: "done"; sources: string[] }
  | { type: "error"; message: string };
