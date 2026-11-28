import { describe, expect, it } from 'vitest';
import { cashDifference, paymentBreakdown, summarizeShiftActivity } from '@/lib/shifts';

describe('manual shift close-out', () => {
  it('lists Cash, M-Pesa, Tigo Pesa, Airtel Money and Card', () => {
    const b = paymentBreakdown({ cash: 5000, mpesa: 2000 });
    expect(b.map((x) => x.label)).toEqual(['Cash', 'M-Pesa', 'Tigo Pesa', 'Airtel Money', 'Card']);
    expect(b[1]?.amount).toBe(2000);
  });
  it('shows a shortage as a negative difference', () => {
    expect(cashDifference(4500, 5000)).toBe(-500);
  });
  it('keeps time-window sales visible and flags sales missing a shift link', () => {
    expect(summarizeShiftActivity([{ total: 120 }, { total: 250 }], 1, 2, 3)).toEqual({
      sales: 2, revenue: 370, rx: 2, stock: 3, unlinkedSales: true,
    });
  });
});
