/** Matches photo files by a unique SKU, barcode or product name. */
const key = (s: string) =>
  s
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9]/g, "");
export function matchPhotosToRows<T extends { name: string }>(
  rows: Record<string, string>[],
  files: T[],
): Map<number, T> {
  const filesByKey = new Map<string, T[]>();
  for (const file of files) {
    const k = key(file.name);
    if (k) filesByKey.set(k, [...(filesByKey.get(k) ?? []), file]);
  }
  const rowsByKey = new Map<string, Set<number>>();
  rows.forEach((row, i) => {
    for (const field of ["sku", "barcode", "name"]) {
      const k = key(row[field] ?? "");
      if (k) rowsByKey.set(k, new Set([...(rowsByKey.get(k) ?? []), i]));
    }
  });
  const out = new Map<number, T>();
  const used = new Set<T>();
  rows.forEach((r, i) => {
    for (const field of ["sku", "barcode", "name"]) {
      const k = key(r[field] ?? "");
      const hits = k ? filesByKey.get(k) : undefined;
      const rowHits = k ? rowsByKey.get(k) : undefined;
      const hit = hits?.length === 1 && rowHits?.size === 1 ? hits[0] : undefined;
      if (hit && !used.has(hit)) {
        out.set(i, hit);
        used.add(hit);
        break;
      }
    }
  });
  return out;
}
