export function rankRecordedSales(rows: { id: string; name: string; amount: number }[]) {
  const totals = new Map<string, { id: string; name: string; amount: number }>();
  for (const row of rows) {
    const previous = totals.get(row.id);
    totals.set(row.id, { ...row, amount: (previous?.amount ?? 0) + row.amount });
  }
  return [...totals.values()]
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);
}
export function compactAxis(value: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(
    value,
  );
}
