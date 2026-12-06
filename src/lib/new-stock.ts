export const NEW_STOCK_DAYS = 15;
const WINDOW = NEW_STOCK_DAYS * 86400000;
/** Current usable receipt batches determine newness, never a permanent product flag. */
export function newStockUntil(receipts: { received_date?: string; created_at?: string }[], createdAt: string): string | null {
  const dates = receipts.map(r => Date.parse(r.received_date || r.created_at || '')).filter(Number.isFinite);
  const last = dates.length ? Math.max(...dates) : Date.parse(createdAt);
  return Number.isFinite(last) ? new Date(last + WINDOW).toISOString() : null;
}
export function isNewStock(product: { stock: number; new_stock_until?: string | null }, now = Date.now()) {
  const until = Date.parse(product.new_stock_until ?? '');
  return product.stock > 0 && until > now && until - WINDOW <= now;
}
