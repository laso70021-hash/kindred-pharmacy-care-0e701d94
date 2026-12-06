import { expect, it } from 'vitest';
import { isNewStock, newStockUntil } from '@/lib/new-stock';
it('expires New labels exactly after fifteen days, with no permanent flag', () => {
  const until = newStockUntil([{ received_date: '2026-12-01' }], '2026-10-01');
  const p = { stock: 2, new_stock_until: until };
  expect(until).toBe('2026-12-16T00:00:00.000Z');
  expect(isNewStock(p, Date.parse('2026-12-15T23:59:59Z'))).toBe(true);
  expect(isNewStock(p, Date.parse('2026-12-16T00:00:00Z'))).toBe(false);
  expect(isNewStock({ ...p, stock: 0 }, Date.parse('2026-12-05'))).toBe(false);
  expect(isNewStock(p, Date.parse('2026-11-30'))).toBe(false);
});
it('uses the latest usable receipt when an existing product is restocked', () => {
  expect(newStockUntil([{received_date:'2026-10-01'}, {received_date:'2026-12-04'}], '2026-09-01')).toBe('2026-12-19T00:00:00.000Z');
  expect(newStockUntil([], 'invalid')).toBeNull();
});
