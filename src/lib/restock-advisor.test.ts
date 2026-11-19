import { describe, it, expect } from 'vitest';
import { computeRestock } from './restock-advisor';
describe('computeRestock', () => {
  it('suggests 30 days of sales plus reorder level minus usable stock', () => {
    const [l] = computeRestock([{ id: 'a', name: 'A', minLevel: 10, stock: 20, sold30: 60, expiring90: 0 }]);
    expect(l!.suggestQty).toBe(50); expect(l!.daysCover).toBe(10); expect(l!.priority).toBe('soon');
  });
  it('treats stock expiring within 90 days as unusable', () => {
    const [l] = computeRestock([{ id: 'a', name: 'A', minLevel: 0, stock: 30, sold30: 30, expiring90: 30 }]);
    expect(l!.priority).toBe('urgent'); expect(l!.suggestQty).toBe(30);
  });
  it('skips products with no sales and no reorder level', () => {
    expect(computeRestock([{ id: 'a', name: 'A', minLevel: 0, stock: 0, sold30: 0, expiring90: 0 }])).toEqual([]);
  });
});
