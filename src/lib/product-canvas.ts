import type { WsBatch, WsProduct } from './pharmacy-types';

export const EXPIRING_SOON_DAYS = 90;
export type CanvasFilter = 'instock' | 'all' | 'out' | 'expiring' | 'expired';

/** Markup on cost: (sell - cost) / cost. */
export const costMarkup = (cost: number, sell: number) => (cost > 0 ? ((sell - cost) / cost) * 100 : 0);
/** Margin on price: (sell - cost) / sell. */
export const profitMargin = (cost: number, sell: number) => (sell > 0 ? ((sell - cost) / sell) * 100 : 0);

export interface CanvasRow {
  key: string; product: WsProduct; batch: WsBatch | null;
  quantity: number; cost: number; sell: number; markup: number; margin: number;
}

export function canvasKpis(products: WsProduct[], batches: WsBatch[]) {
  const sellById = new Map(products.map((p) => [p.id, p.selling_price]));
  const live = batches.filter((b) => b.quantity > 0 && b.days_to_expiry >= 0);
  return {
    sellingValue: live.reduce((a, b) => a + b.quantity * (sellById.get(b.product_id) || 0), 0),
    buyingValue: live.reduce((a, b) => a + b.quantity * b.cost_per_unit, 0),
    inStock: products.filter((p) => p.is_active && p.stock > 0).length,
    outOfStock: products.filter((p) => p.is_active && p.stock <= 0).length,
    expiringSoon: new Set(live.filter((b) => b.days_to_expiry <= EXPIRING_SOON_DAYS).map(b => b.product_id)).size,
    expired: new Set(batches.filter((b) => b.quantity > 0 && b.days_to_expiry < 0).map(b => b.product_id)).size,
  };
}

export function canvasRows(products: WsProduct[], batches: WsBatch[], filter: CanvasFilter): CanvasRow[] {
  const grouped = new Map<string, WsBatch[]>();
  for (const batch of batches) {
    if (batch.quantity <= 0) continue;
    const own = grouped.get(batch.product_id);
    if (own) own.push(batch); else grouped.set(batch.product_id, [batch]);
  }
  return products.flatMap(p => {
    const own = grouped.get(p.id) ?? [];
    const eligible = own.filter(b => filter === 'expired' ? b.days_to_expiry < 0 : b.days_to_expiry >= 0 && (filter !== 'expiring' || b.days_to_expiry <= EXPIRING_SOON_DAYS));
    if (filter === 'instock' && (!p.is_active || p.stock <= 0)) return [];
    if (filter === 'out' && (!p.is_active || p.stock > 0)) return [];
    if ((filter === 'expired' || filter === 'expiring') && !eligible.length) return [];
    const quantity = filter === 'expired' || filter === 'expiring' ? eligible.reduce((n,b) => n+b.quantity,0) : p.stock;
    const weight = eligible.reduce((n,b) => n+b.quantity,0);
    const cost = weight ? eligible.reduce((n,b) => n+b.quantity*b.cost_per_unit,0)/weight : p.cost_price;
    const batch = eligible.slice().sort((a,b) => a.expiry_date.localeCompare(b.expiry_date))[0] ?? null;
    return [{ key: p.id, product: p, batch, quantity, cost, sell: p.selling_price, markup: costMarkup(cost,p.selling_price), margin: profitMargin(cost,p.selling_price) }];
  });
}
