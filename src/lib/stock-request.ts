/** Replenish to a configured minimum; confirmed incoming stock prevents repeat requests. */
export function stockRequestNeed(available: number, minimum: number | null, incoming: number) {
  if (![available, incoming].every(Number.isFinite) || available < 0 || incoming < 0)
    throw new Error('Verified stock quantities are required');
  if (minimum == null || !Number.isFinite(minimum) || minimum <= 0) return null;
  return Math.max(0, Math.ceil(minimum - available - incoming));
}

export type StockRequestFilter = 'all' | 'low' | 'out' | 'recommended';
export interface StockRequestRow {
  product_id: string;
  name: string;
  generic_name: string;
  strength: string;
  dosage_form: string;
  sku: string;
  barcode: string;
  available: number;
  minimum: number | null;
  incoming: number;
  source_available: number | null;
  on_hand?: number;
  reserved?: number;
  pending_customer_orders?: number | null;
  unit_of_measurement?: string;
  packaging?: string;
}

export function filterStockRequests(rows: StockRequestRow[], filter: StockRequestFilter, search: string) {
  const query = search.trim().toLocaleLowerCase();
  return rows.filter(row => {
    if (![row.name, row.generic_name, row.strength, row.sku, row.barcode].join(' ').toLocaleLowerCase().includes(query)) return false;
    if (filter === 'out') return row.available === 0;
    if (filter === 'low') return row.available > 0 && row.minimum != null && row.available < row.minimum;
    if (filter === 'recommended') return (stockRequestNeed(row.available, row.minimum, row.incoming) ?? 0) > 0;
    return true;
  });
}

/** Receiver payloads carry comments only. Quantities come exclusively from the manifest. */
export function receiptComments(items: { id: string }[], comments: Record<string, string>) {
  return items.map(item => ({ item_id: item.id, note: (comments[item.id] ?? '').trim() }));
}
