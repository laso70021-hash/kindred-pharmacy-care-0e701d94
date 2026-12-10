import type { EntryError, EntryRow } from './entry-model';

export type IssueCategory = 'product' | 'batch' | 'stock' | 'pricing' | 'supplier' | 'file' | 'duplicate';
export type IssueSeverity = 'error' | 'warning';
export type IssueAction =
  | { kind: 'edit'; label: string }
  | { kind: 'set'; label: string; value: string }
  | { kind: 'exclude'; label: string };
export interface ImportIssue {
  id: string; row: number; index: number; column: string; original: string; product: string;
  category: IssueCategory; severity: IssueSeverity; explanation: string; actions: IssueAction[];
}

const catOf = (column: string, reason: string): IssueCategory => {
  if (/duplicate|already exists|unique/i.test(reason)) return 'duplicate';
  if (/price|cost/.test(column)) return 'pricing';
  if (/supplier/.test(column)) return 'supplier';
  if (/expiry|batch|manufactur|received/.test(column)) return 'batch';
  if (/quantity|stock|branch|unit/.test(column)) return 'stock';
  if (column === 'file') return 'file';
  return 'product';
};

/** Turns raw validation errors + extra business checks into explained issues with fix options. Never changes data. */
export function detectImportIssues(rows: EntryRow[], errors: EntryError[], excluded: Set<number>, today = new Date().toISOString().slice(0, 10)): ImportIssue[] {
  const out: ImportIssue[] = [];
  const name = (i: number) => rows[i]?.['name'] || rows[i]?.['product_sku'] || `Row ${i + 2}`;
  const push = (index: number, column: string, severity: IssueSeverity, explanation: string, actions: IssueAction[], reason = explanation) => {
    if (excluded.has(index)) return;
    out.push({ id: `${index}:${column}:${severity}:${reason}`, row: index + 2, index, column, original: rows[index]?.[column] ?? '', product: name(index), category: catOf(column, reason), severity, explanation, actions });
  };
  for (const e of errors) {
    if (e.row < 2) { out.push({ id: `file:${out.length}`, row: 0, index: -1, column: e.column, original: '', product: 'Whole file', category: 'file', severity: 'error', explanation: e.reason, actions: [] }); continue; }
    const i = e.row - 2; const v = rows[i]?.[e.column] ?? '';
    const actions: IssueAction[] = [{ kind: 'edit', label: 'Enter the correct value' }];
    const trimmed = v.trim().replace(/\s+/g, ' ');
    if (trimmed !== v) actions.push({ kind: 'set', label: 'Remove extra spaces', value: trimmed });
    const num = v.replace(/[^0-9.-]/g, '');
    if (/price|cost|quantity|level/.test(e.column) && num && num !== v && !Number.isNaN(Number(num))) actions.push({ kind: 'set', label: `Convert to number ${num}`, value: num });
    if (/already expired/i.test(e.reason)) actions.push({ kind: 'set', label: 'Import with quantity 0', value: '0' });
    actions.push({ kind: 'exclude', label: 'Skip this row (fix later)' });
    push(i, /already expired/i.test(e.reason) ? 'quantity' : e.column, 'error', e.reason, /already expired/i.test(e.reason) ? actions.map(a => a.kind === 'set' && a.value === '0' ? a : a) : actions, e.reason);
  }
  const skus = new Map<string, number>();
  rows.forEach((r, i) => {
    const sell = Number(r['selling_price']); const cost = Number(r['cost_price']);
    if (r['selling_price'] !== undefined && r['selling_price'] !== '' && sell === 0) push(i, 'selling_price', 'warning', 'Selling price is zero. Is this a free item?', [{ kind: 'edit', label: 'Enter selling price' }, { kind: 'exclude', label: 'Skip this row' }]);
    if (sell > 0 && cost > 0 && sell < cost) push(i, 'selling_price', 'warning', `Selling price (${sell}) is below cost (${cost}); each sale loses money.`, [{ kind: 'edit', label: 'Correct selling price' }, { kind: 'set', label: `Use cost price ${cost}`, value: String(cost) }, { kind: 'exclude', label: 'Skip this row' }]);
    const exp = r['expiry_date'] ?? ''; const days = /^\d{4}-\d{2}-\d{2}$/.test(exp) ? (Date.parse(exp) - Date.parse(today)) / 864e5 : null;
    if (days !== null && days >= 0 && days <= 90 && Number(r['quantity']) > 0) push(i, 'expiry_date', 'warning', `Batch expires in ${Math.round(days)} days.`, [{ kind: 'edit', label: 'Confirm or correct date' }, { kind: 'exclude', label: 'Skip this row' }]);
    if (r['quantity'] !== undefined && r['quantity'] !== '' && !Number.isInteger(Number(r['quantity']))) push(i, 'quantity', 'warning', 'Quantity is not a whole number.', [{ kind: 'set', label: `Round to ${Math.round(Number(r['quantity']) || 0)}`, value: String(Math.round(Number(r['quantity']) || 0)) }, { kind: 'edit', label: 'Enter quantity' }]);
    const sku = (r['sku'] ?? '').trim().toLowerCase();
    if (sku) { if (skus.has(sku)) push(i, 'sku', 'error', `Same SKU as row ${skus.get(sku)! + 2} in this file.`, [{ kind: 'edit', label: 'Give a different SKU' }, { kind: 'exclude', label: 'Skip duplicate row' }], 'duplicate'); else skus.set(sku, i); }
  });
  return out;
}

export const blockingRows = (issues: ImportIssue[]) => new Set(issues.filter(i => i.severity === 'error' && i.index >= 0).map(i => i.index));
