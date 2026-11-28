import type { EntryRow } from './entry-model';
import type { WsBatch } from './pharmacy-types';

/** Quantity in product editing is a counted batch total, never an additive receipt. */
export function productStockEdit(row: EntryRow, productId: string, batches: WsBatch[], branches: { id: string; code: string | null }[], today = new Date().toISOString().slice(0, 10)) {
  const value = (row['quantity'] ?? '').trim();
  if (!value) return { kind: 'none' } as const;
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('Stock quantity must be a non-negative whole number');
  const quantity = Number(value);
  const branch = branches.find(b => b.code?.toLowerCase() === row['branch_code']?.trim().toLowerCase());
  if (!branch) throw new Error('Select a branch for the stock quantity');
  const batchNumber = row['batch_number']?.trim();
  if (!batchNumber) throw new Error('Enter a batch number for the stock quantity');
  const batch = batches.find(b => b.product_id === productId && b.branch_id === branch.id && b.batch_number.toLowerCase() === batchNumber.toLowerCase());
  if (batch) {
    if (batch.quantity === quantity) return { kind: 'none' } as const;
    if (quantity > 0 && batch.expiry_date < today) throw new Error('This batch has expired. Enter a new batch number and expiry date to receive fresh stock.');
    if (row['expiry_date'] !== batch.expiry_date) throw new Error('Use a new batch number when receiving stock with a different expiry date.');
    return { kind: 'correct', batch, quantity, branchId: branch.id } as const;
  }
  if (quantity === 0) return { kind: 'none' } as const;
  if (!row['expiry_date'] || row['expiry_date'] < today) throw new Error('Enter a current expiry date for the new stock');
  return { kind: 'receive', branchId: branch.id, row: { product_sku: row['sku'] ?? '', branch_code: branch.code ?? '', batch_number: batchNumber, quantity: String(quantity), expiry_date: row['expiry_date'], cost_per_unit: row['cost_price'] ?? '0' } } as const;
}
