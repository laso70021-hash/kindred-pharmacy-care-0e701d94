import { describe, expect, it } from 'vitest';
import { detectImportIssues, blockingRows } from './import-issues';

describe('import issues', () => {
  it('flags selling below cost as warning with fix options', () => {
    const r = detectImportIssues([{ name: 'A', selling_price: '500', cost_price: '700' }], [], new Set());
    expect(r[0]!.severity).toBe('warning');
    expect(r[0]!.actions.some(a => a.kind === 'set' && a.value === '700')).toBe(true);
  });
  it('excluded rows produce no issues and do not block', () => {
    const r = detectImportIssues([{ name: 'A' }], [{ row: 2, column: 'sku', reason: 'Required' }], new Set([0]));
    expect(r).toHaveLength(0);
    expect(blockingRows(r).size).toBe(0);
  });
  it('detects in-file duplicate SKU as blocking', () => {
    const r = detectImportIssues([{ sku: 'X1' }, { sku: 'x1' }], [], new Set());
    expect([...blockingRows(r)]).toEqual([1]);
  });
  it('offers number conversion for text prices', () => {
    const r = detectImportIssues([{ selling_price: 'TZS 1500' }], [{ row: 2, column: 'selling_price', reason: 'Must be a number' }], new Set());
    expect(r[0]!.actions.some(a => a.kind === 'set' && a.value === '1500')).toBe(true);
  });
  it('keeps the remaining issue identity stable when an earlier row is corrected', () => {
    const rows=[{name:'Nifedipine',unit_of_measurement:'bad'},{name:'Zinc',unit_of_measurement:'bad'}];
    const errors=[{row:2,column:'unit_of_measurement',reason:'Choose a unit'},{row:3,column:'unit_of_measurement',reason:'Choose a unit'}];
    const before=detectImportIssues(rows,errors,new Set());
    const after=detectImportIssues([{...rows[0],unit_of_measurement:'tablet'},rows[1]!],errors.slice(1),new Set());
    expect(after[0]?.id).toBe(before[1]?.id);
  });
});
