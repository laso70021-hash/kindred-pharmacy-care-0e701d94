import type { EntryRow } from './entry-model';
import type { WsBranch } from './pharmacy-types';

export function selectedImportBranch(branches: WsBranch[], id: string): WsBranch | undefined {
  return branches.find(branch => branch.id === id && branch.is_active && branch.code.trim() !== '');
}

export function assignProductImportBranch(rows: EntryRow[], branch: WsBranch | undefined): EntryRow[] {
  if (!branch?.is_active || !branch.code.trim()) throw new Error('Select an active branch before uploading or importing products.');
  return rows.map(row => ({ ...row, branch_code: branch.code }));
}