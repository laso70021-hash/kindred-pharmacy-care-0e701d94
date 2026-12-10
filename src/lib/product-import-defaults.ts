import type { EntryRow } from './entry-model';
import { normalizeProductUnit } from './import-normalize';

/** User-requested import default, not a manufacturer-verified shelf life. */
export function defaultImportExpiry(importedAt = new Date()): string {
  const parts = new Intl.DateTimeFormat('en', {timeZone:'Africa/Nairobi', year:'numeric',month:'numeric',day:'numeric'}).formatToParts(importedAt);
  const part = (type: string) => Number(parts.find(p => p.type === type)!.value);
  const year = part('year') + 3;
  const month = part('month') - 1;
  const day = Math.min(part('day'), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Staging defaults preserve supplied details and never invent prices or stock. */
export function completeProductImportRows(rows: EntryRow[], importedAt = new Date()): EntryRow[] {
  const expiry = defaultImportExpiry(importedAt);
  return rows.map(source => {
    const row = { ...source };
    const name = row['name']?.trim() || row['generic_name']?.trim() || row['brand_name']?.trim();
    if (!name) return row;
    row['name'] = name;
    for (const field of ['generic_name', 'brand_name', 'description'])
      if (!row[field]?.trim()) row[field] = name;
    const sourceUnit = row['unit_of_measurement']?.trim() ?? '';
    if (sourceUnit) {
      row['unit_of_measurement'] = normalizeProductUnit(sourceUnit);
      if (!row['dosage_form']?.trim() && ['tablet', 'capsule'].includes(row['unit_of_measurement']))
        row['dosage_form'] = sourceUnit;
    }
    if (!row['expiry_date']?.trim()) row['expiry_date'] = expiry;
    return row;
  });
}

/** Late enrichment must not restore stale values over a user's edits. */
export function mergeImportCorrections(current: EntryRow[], before: EntryRow[], after: EntryRow[]): EntryRow[] {
  if (current.length !== before.length || before.length !== after.length) return current;
  return current.map((row, index) => {
    const original = before[index]!;
    if (row['name'] !== original['name'] || row['sku'] !== original['sku']) return row;
    const next = { ...row };
    for (const [field, value] of Object.entries(after[index]!))
      if ((row[field] ?? '') === (original[field] ?? '')) next[field] = value;
    return next;
  });
}
