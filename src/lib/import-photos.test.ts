import { describe, it, expect } from 'vitest';
import { matchPhotosToRows } from './import-photos';
describe('matchPhotosToRows', () => {
  const rows = [{ sku: 'PH-428126', name: 'VIGOR DOCTOR' }, { sku: 'PH-1', name: 'Speniv Susp 100ml' }, { sku: 'X', name: 'None' }];
  it('matches by SKU first, then by name, ignoring case and symbols', () => {
    const m = matchPhotosToRows(rows, [{ name: 'ph428126.JPG' }, { name: 'speniv-susp-100ml.png' }]);
    expect(m.get(0)?.name).toBe('ph428126.JPG');
    expect(m.get(1)?.name).toBe('speniv-susp-100ml.png');
    expect(m.has(2)).toBe(false);
  });
});
