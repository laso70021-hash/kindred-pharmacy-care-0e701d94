/** Matches bulk-uploaded photo files to import rows by SKU, barcode or product name (file name without extension). */
const key = (s: string) => s.toLowerCase().replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z0-9]/g, '');
export function matchPhotosToRows<T extends { name: string }>(rows: Record<string, string>[], files: T[]): Map<number, T> {
  const byKey = new Map<string, T>();
  for (const f of files) { const k = key(f.name); if (k && !byKey.has(k)) byKey.set(k, f); }
  const out = new Map<number, T>();
  rows.forEach((r, i) => {
    for (const field of ['sku', 'barcode', 'name', 'brand_name']) {
      const k = key(r[field] ?? '');
      const hit = k ? byKey.get(k) : undefined;
      if (hit) { out.set(i, hit); break; }
    }
  });
  return out;
}
