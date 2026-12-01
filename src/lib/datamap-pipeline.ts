import { ENTRY_MODELS, type EntryRow } from './entry-model';
import { HEADER_ALIASES, normalizeImportValue } from './import-normalize';
import type { WsBranch } from './pharmacy-types';

export const PRODUCT_FIELDS = ENTRY_MODELS.products.fields;
export const PRODUCT_FIELD_KEYS = PRODUCT_FIELDS.map((f) => f.key);

export const PROTECTED_FIELDS = new Set<string>([
  'name',
  'sku',
  'barcode',
  'cost_price',
  'selling_price',
  'min_stock_level',
  'quantity',
  'branch_code',
  'batch_number',
  'expiry_date',
]);

export const APPROVED_DESCRIPTIVE_FIELDS = new Set<string>([
  'generic_name',
  'brand_name',
  'category_name',
  'description',
  'dosage_form',
  'strength',
  'unit_of_measurement',
  'packaging',
  'supplier_name',
  'is_prescription_required',
]);

export type ProvenanceSource =
  | 'source'
  | 'document_header'
  | 'merged_cell'
  | 'catalogue_exact'
  | 'catalogue_identity'
  | 'ai_enrichment'
  | 'branch_default'
  | 'system_default'
  | 'unresolved'
  | 'ambiguous';

export interface CellProvenance {
  source: ProvenanceSource;
  detail?: string;
}

export interface MergedRange {
  startRow: number;
  endRow: number;
  startCol: number;
  endCol: number;
}

export interface ExtractedTable {
  headers: string[];
  rows: string[][];
  documentHeaders: Partial<Record<'supplier_name' | 'category_name' | 'branch_code', string>>;
  mergedCells: Set<string>; // `${rowIdx}:${colIdx}` (0-based in `rows`)
}

export interface DataMapStagedRow {
  id: string;
  values: EntryRow;
  provenance: Record<string, CellProvenance>;
  unresolved: string[];
  ambiguous: string[];
}

const normHeader = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
const normText = (s: string | undefined) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

const HEADER_META_PATTERNS: Array<{ key: 'supplier_name' | 'category_name' | 'branch_code'; re: RegExp }> = [
  { key: 'supplier_name', re: /^(?:supplier|vendor|distributor|wholesaler)\s*[:\-]\s*(.+)$/i },
  { key: 'category_name', re: /^(?:category|department|group)\s*[:\-]\s*(.+)$/i },
  { key: 'branch_code', re: /^(?:branch(?:\s*code)?|location)\s*[:\-]\s*(.+)$/i },
];

/** Extracts optional document-level header metadata, locates the table header row, and applies explicit merged ranges only within valid scope. */
export function extractStructuredGrid(rawGrid: string[][], mergedRanges: MergedRange[] = []): ExtractedTable {
  const documentHeaders: ExtractedTable['documentHeaders'] = {};
  let headerRowIdx = 0;

  for (let i = 0; i < Math.min(rawGrid.length, 6); i++) {
    const nonEmpty = (rawGrid[i] ?? []).map((c) => c.trim()).filter(Boolean);
    if (nonEmpty.length === 0) { headerRowIdx = i + 1; continue; }
    if (nonEmpty.length <= 2) {
      const joined = nonEmpty.join(': ');
      let matchedMeta = false;
      for (const { key, re } of HEADER_META_PATTERNS) {
        const m = joined.match(re) ?? nonEmpty[0]?.match(re);
        if (m?.[1]?.trim()) {
          documentHeaders[key] = m[1].trim();
          matchedMeta = true;
        }
      }
      if (matchedMeta) { headerRowIdx = i + 1; continue; }
    }
    headerRowIdx = i;
    break;
  }

  const rawHeaders = (rawGrid[headerRowIdx] ?? []).map((h, idx) => h.trim() || `Column ${idx + 1}`);
  const dataStart = headerRowIdx + 1;
  const rows = rawGrid.slice(dataStart).map((r) => rawHeaders.map((_, c) => String(r[c] ?? '').trim()));
  const mergedCells = new Set<string>();

  for (const range of mergedRanges) {
    if (range.endRow < dataStart) continue;
    const startDataRow = Math.max(0, range.startRow - dataStart);
    const endDataRow = Math.min(rows.length - 1, range.endRow - dataStart);
    const anchorVal = (rawGrid[range.startRow]?.[range.startCol] ?? '').trim();
    if (!anchorVal) continue;
    for (let r = startDataRow; r <= endDataRow; r++) {
      for (let c = range.startCol; c <= Math.min(range.endCol, rawHeaders.length - 1); c++) {
        if (r === startDataRow && c === range.startCol) continue;
        const row = rows[r];
        if (row && !row[c]) {
          row[c] = anchorVal;
          mergedCells.add(`${r}:${c}`);
        }
      }
    }
  }

  const filteredRows: string[][] = [];
  const remappedMerged = new Set<string>();
  rows.forEach((r, origIdx) => {
    if (!r.some((v) => v !== '')) return;
    const newIdx = filteredRows.length;
    filteredRows.push(r);
    for (let c = 0; c < r.length; c++) {
      if (mergedCells.has(`${origIdx}:${c}`)) remappedMerged.add(`${newIdx}:${c}`);
    }
  });

  return { headers: rawHeaders, rows: filteredRows, documentHeaders, mergedCells: remappedMerged };
}

/** Deterministic column mapping against the official 21-column product schema. */
export function deterministicMapHeaders(headers: string[]): Record<string, string> {
  const used = new Set<string>();
  const mapping: Record<string, string> = {};
  for (const f of PRODUCT_FIELDS) {
    const match =
      headers.find((h) => !used.has(h) && h.toLowerCase() === f.key) ??
      headers.find((h) => !used.has(h) && (normHeader(h) === normHeader(f.key) || normHeader(h) === normHeader(f.label))) ??
      headers.find((h) => !used.has(h) && (HEADER_ALIASES[f.key] ?? []).includes(normHeader(h)));
    mapping[f.key] = match ?? '';
    if (match) used.add(match);
  }
  return mapping;
}

export type CatalogueMatchResult =
  | { status: 'exact'; product: EntryRow; by: 'sku' | 'barcode' }
  | { status: 'identity'; product: EntryRow }
  | { status: 'ambiguous'; count: number }
  | { status: 'none' };

/** Matches tenant catalogue strictly by exact SKU/barcode first, then unambiguous identity (name + strength + dosage_form + packaging). */
export function matchCatalogueProduct(row: EntryRow, catalogue: EntryRow[]): CatalogueMatchResult {
  const sku = normText(row['sku']);
  if (sku) {
    const hits = catalogue.filter((c) => normText(c['sku']) === sku);
    if (hits.length === 1 && hits[0]) return { status: 'exact', product: hits[0], by: 'sku' };
    if (hits.length > 1) return { status: 'ambiguous', count: hits.length };
  }
  const barcode = normText(row['barcode']);
  if (barcode) {
    const hits = catalogue.filter((c) => normText(c['barcode']) === barcode);
    if (hits.length === 1 && hits[0]) return { status: 'exact', product: hits[0], by: 'barcode' };
    if (hits.length > 1) return { status: 'ambiguous', count: hits.length };
  }
  const name = normText(row['name']);
  if (!name) return { status: 'none' };
  const strength = normText(row['strength']);
  const form = normText(row['dosage_form']);
  const pack = normText(row['packaging']);

  const candidates = catalogue.filter((c) => {
    if (normText(c['name']) !== name) return false;
    if (strength && normText(c['strength']) && normText(c['strength']) !== strength) return false;
    if (form && normText(c['dosage_form']) && normText(c['dosage_form']) !== form) return false;
    if (pack && normText(c['packaging']) && normText(c['packaging']) !== pack) return false;
    return true;
  });
  if (candidates.length === 1 && candidates[0]) return { status: 'identity', product: candidates[0] };
  if (candidates.length > 1) return { status: 'ambiguous', count: candidates.length };
  return { status: 'none' };
}

/** Deterministic fill with per-cell provenance, zero preservation, protected-field guards, and unresolved/ambiguous flagging. */
export function runDeterministicFill(params: {
  extracted: ExtractedTable;
  mapping: Record<string, string>;
  catalogue: EntryRow[];
  selectedBranch: WsBranch | undefined;
}): DataMapStagedRow[] {
  const { extracted, mapping, catalogue, selectedBranch } = params;
  const headerIndex = new Map(extracted.headers.map((h, i) => [h, i]));

  return extracted.rows.map((rawRow, rowIdx) => {
    const values: EntryRow = {};
    const provenance: Record<string, CellProvenance> = {};
    const unresolved: string[] = [];
    const ambiguous: string[] = [];

    for (const field of PRODUCT_FIELDS) {
      const mappedHeader = mapping[field.key] ?? '';
      const colIdx = mappedHeader ? headerIndex.get(mappedHeader) : undefined;
      const rawVal = colIdx !== undefined ? (rawRow[colIdx] ?? '') : '';
      const normalized = rawVal !== '' ? normalizeImportValue(field, rawVal) : '';
      if (normalized !== '') {
        values[field.key] = normalized;
        const fromMerged = colIdx !== undefined && extracted.mergedCells.has(`${rowIdx}:${colIdx}`);
        provenance[field.key] = { source: fromMerged ? 'merged_cell' : 'source' };
      } else {
        values[field.key] = '';
      }
    }

    // Document-level headers fill only approved descriptive fields when blank
    for (const key of ['supplier_name', 'category_name'] as const) {
      if (!values[key] && extracted.documentHeaders[key]) {
        values[key] = extracted.documentHeaders[key]!;
        provenance[key] = { source: 'document_header' };
      }
    }

    // Tenant-authorized catalogue lookup (approved descriptive fields only; never copy stock/batch/expiry/prices from another batch)
    const match = matchCatalogueProduct(values, catalogue);
    if (match.status === 'exact' || match.status === 'identity') {
      const src: ProvenanceSource = match.status === 'exact' ? 'catalogue_exact' : 'catalogue_identity';
      for (const key of APPROVED_DESCRIPTIVE_FIELDS) {
        const catVal = (match.product[key] ?? '').trim();
        if (!values[key] && catVal) {
          values[key] = catVal;
          provenance[key] = { source: src, detail: match.status === 'exact' ? `Matched by ${match.by}` : 'Matched by identity' };
        }
      }
    } else if (match.status === 'ambiguous') {
      ambiguous.push('name');
      provenance['name'] = { source: 'ambiguous', detail: `${match.count} matching catalogue products` };
    }

    // Authorized branch default
    if (selectedBranch?.is_active && selectedBranch.code.trim()) {
      values['branch_code'] = selectedBranch.code;
      provenance['branch_code'] = { source: 'branch_default', detail: selectedBranch.name };
    }

    // Configured system defaults (only when blank, never overwriting explicit 0)
    for (const field of PRODUCT_FIELDS) {
      if (values[field.key] === '' && field.default !== undefined) {
        values[field.key] = field.default;
        provenance[field.key] = { source: 'system_default' };
      }
    }

    // Flag unresolved required cells without inventing values
    for (const field of PRODUCT_FIELDS) {
      if (field.required && !values[field.key]?.trim()) {
        unresolved.push(field.key);
        provenance[field.key] = { source: 'unresolved', detail: 'Required value missing' };
      }
    }
    if (Number(values['quantity']) > 0) {
      for (const batchKey of ['batch_number', 'expiry_date', 'branch_code'] as const) {
        if (!values[batchKey]?.trim()) {
          if (!unresolved.includes(batchKey)) unresolved.push(batchKey);
          provenance[batchKey] = { source: 'unresolved', detail: 'Required when opening stock > 0' };
        }
      }
    }

    return { id: `row-${rowIdx + 1}`, values, provenance, unresolved, ambiguous };
  });
}

export interface AiEnrichmentPatch {
  rowIndex: number;
  fields: Partial<Record<string, string>>;
}

/** Applies bounded AI enrichment ONLY to blank approved descriptive fields; strictly blocks protected fields and preserves existing values. */
export function mergeAiEnrichment(rows: DataMapStagedRow[], patches: AiEnrichmentPatch[]): DataMapStagedRow[] {
  const byIdx = new Map(patches.map((p) => [p.rowIndex, p.fields]));
  return rows.map((row, idx) => {
    const patch = byIdx.get(idx);
    if (!patch) return row;
    const nextValues = { ...row.values };
    const nextProv = { ...row.provenance };
    let changed = false;

    for (const [key, rawVal] of Object.entries(patch)) {
      if (PROTECTED_FIELDS.has(key) || !APPROVED_DESCRIPTIVE_FIELDS.has(key)) continue;
      if (nextValues[key]?.trim()) continue;
      const fieldDef = PRODUCT_FIELDS.find((f) => f.key === key);
      const val = fieldDef ? normalizeImportValue(fieldDef, String(rawVal ?? '')) : String(rawVal ?? '').trim();
      if (!val) continue;
      if (fieldDef?.options && !fieldDef.options.includes(val)) continue;
      nextValues[key] = val;
      nextProv[key] = { source: 'ai_enrichment' };
      changed = true;
    }
    if (!changed) return row;
    const nextUnresolved = row.unresolved.filter((k) => !nextValues[k]?.trim());
    return { ...row, values: nextValues, provenance: nextProv, unresolved: nextUnresolved };
  });
}

/** Deterministic fingerprint to prevent duplicate staging for identical uploads. */
export function buildUploadFingerprint(pharmacyId: string, branchId: string, fileName: string, contentSample: string): string {
  const raw = `${pharmacyId}|${branchId}|${fileName.toLowerCase()}|${contentSample.slice(0, 4096)}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `dm-${(h >>> 0).toString(16)}-${raw.length}`;
}