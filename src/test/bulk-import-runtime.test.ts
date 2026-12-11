import { expect, it } from 'vitest';
import { bulkImportStatementTimeout } from '@/lib/bulk-import-runtime';

it('gives bounded imports time to finish without changing other query budgets', () => {
  const args = { _rows: Array.from({ length: 3317 }, () => ({})) };
  expect(bulkImportStatementTimeout({ kind: 'rpc', name: 'enterprise_import_preview', args })).toBe(120_000);
  expect(bulkImportStatementTimeout({ kind: 'rpc', name: 'enterprise_commit_import', args })).toBe(300_000);
  expect(bulkImportStatementTimeout({ kind: 'rpc', name: 'import_business_rows', args })).toBe(300_000);
  expect(bulkImportStatementTimeout({ kind: 'rpc', name: 'create_sale', args })).toBeNull();
  expect(bulkImportStatementTimeout({ kind: 'table', name: 'enterprise_commit_import', args })).toBeNull();
  for (const rows of [undefined, {}, [], Array.from({ length: 5001 }, () => ({}))])
    expect(bulkImportStatementTimeout({ kind: 'rpc', name: 'enterprise_commit_import', args: { _rows: rows } })).toBeNull();
});
