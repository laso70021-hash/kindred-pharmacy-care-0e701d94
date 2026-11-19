import { describe, expect, it } from 'vitest';
import { assignProductImportBranch, selectedImportBranch } from './import-branch';
import type { WsBranch } from './pharmacy-types';

const branch: WsBranch = { id: 'branch-2', code: '002', name: 'Second branch', is_active: true, is_main: false, address: '', phone: '', created_at: '' };

describe('product import branch selection', () => {
  it('requires an explicit selection rather than defaulting to the first branch', () => {
    expect(selectedImportBranch([branch], '')).toBeUndefined();
    expect(() => assignProductImportBranch([{ name: 'Paracetamol' }], undefined)).toThrow('Select an active branch');
  });
  it('rejects inactive branches', () => {
    const inactive = { ...branch, is_active: false };
    expect(selectedImportBranch([inactive], inactive.id)).toBeUndefined();
    expect(() => assignProductImportBranch([{ quantity: '3' }], inactive)).toThrow();
  });
  it('assigns every product to the selected branch even when the file specifies another branch', () => {
    expect(assignProductImportBranch([{ quantity: '5', branch_code: '001' }, { quantity: '0' }], branch)).toEqual([
      { quantity: '5', branch_code: '002' }, { quantity: '0', branch_code: '002' },
    ]);
  });
});