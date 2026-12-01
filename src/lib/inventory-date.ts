/** Normalize a fully specified year-first date, without guessing missing parts or day/month order. */
export function normalizeInventoryDate(value: string): string {
  const raw = value.trim();
  const match = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!match || Number(match[1]) < 1) return value;
  const iso = `${match[1]}-${match[2]!.padStart(2, "0")}-${match[3]!.padStart(2, "0")}`;
  const timestamp = Date.parse(iso);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === iso
    ? iso
    : value;
}
