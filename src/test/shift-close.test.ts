import { describe, expect, it } from 'vitest';
import { autoStartRemaining, cashDifference, paymentBreakdown, shiftRequired, summarizeShiftActivity } from '@/lib/shifts';

describe('shift auto-start and close-out', () => {
  it('auto-starts after exactly 2 minutes', () => {
    expect(autoStartRemaining(0, 0)).toBe(120);
    expect(autoStartRemaining(0, 119_000)).toBe(1);
    expect(autoStartRemaining(0, 120_000)).toBe(0);
  });
  it('only staff need a shift, not owners or admins', () => {
    expect(shiftRequired('cashier')).toBe(true);
    expect(shiftRequired('owner')).toBe(false);
    expect(shiftRequired('admin')).toBe(false);
  });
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
