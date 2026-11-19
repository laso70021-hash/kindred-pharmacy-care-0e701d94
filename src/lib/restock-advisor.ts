/** Deterministic restock maths; AI only explains/prioritises these numbers. */
export interface RestockInput { id: string; name: string; minLevel: number; stock: number; sold30: number; expiring90: number }
export interface RestockLine extends RestockInput { dailyRate: number; daysCover: number | null; suggestQty: number; priority: 'urgent' | 'soon' | 'watch' }
export function computeRestock(items: RestockInput[], targetDays = 30): RestockLine[] {
  return items.map((p) => {
    const dailyRate = p.sold30 / 30;
    const usable = Math.max(0, p.stock - p.expiring90);
    const daysCover = dailyRate > 0 ? Math.floor(usable / dailyRate) : null;
    const need = Math.ceil(dailyRate * targetDays) + p.minLevel - usable;
    const suggestQty = Math.max(0, need);
    const priority: RestockLine['priority'] = usable <= 0 || (daysCover !== null && daysCover < 7) ? 'urgent' : (daysCover !== null && daysCover < 21) || usable <= p.minLevel ? 'soon' : 'watch';
    return { ...p, dailyRate: Math.round(dailyRate * 100) / 100, daysCover, suggestQty, priority };
  }).filter((l) => l.suggestQty > 0 && (l.sold30 > 0 || l.minLevel > 0))
    .sort((a, b) => ['urgent', 'soon', 'watch'].indexOf(a.priority) - ['urgent', 'soon', 'watch'].indexOf(b.priority) || b.sold30 - a.sold30);
}
