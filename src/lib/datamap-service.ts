import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { fillBarcodes, validateEntries, type EntryReferences, type EntryRow } from './entry-model';
import { detectImportIssues, type ImportIssue } from './import-issues';
import type { WsBranch } from './pharmacy-types';
import {
  APPROVED_DESCRIPTIVE_FIELDS,
  buildUploadFingerprint,
  deterministicMapHeaders,
  extractStructuredGrid,
  mergeAiSuggestions,
  PRODUCT_FIELDS,
  runDeterministicFill,
  type AiEnrichmentPatch,
  type DataMapStagedRow,
  type MergedRange,
} from './datamap-pipeline';

export interface DataMapPipelineDeps {
  aiMapColumns?: (input: { headers: string[]; sample: string[][]; fields: { key: string; label: string }[] }) => Promise<{ mapping: Record<string, string>; error: string | null }>;
  aiEnrichRows?: (rows: Array<{ rowIndex: number; name: string; generic_name?: string; brand_name?: string; strength?: string; dosage_form?: string; packaging?: string; missing: string[] }>) => Promise<{ patches: AiEnrichmentPatch[]; error: string | null }>;
  persistStaging?: (params: { pharmacyId: string; branchId: string; fileName: string; mime: string; mode: 'upload' | 'camera' | 'image'; fingerprint: string; rows: DataMapStagedRow[] }) => Promise<{ reviewId: string | null; revision: number; deduplicated: boolean; error: string | null }>;
}

export interface DataMapPipelineResult {
  headers: string[];
  sourceRows: string[][];
  mapping: Record<string, string>;
  stagedRows: DataMapStagedRow[];
  entryRows: EntryRow[];
  issues: ImportIssue[];
  reviewId: string | null;
  stagingError: string | null;
  aiNotice: string | null;
  deduplicated: boolean;
}

/** Persists staged DataMap rows through existing RLS-protected RPCs with fingerprint deduplication. */
export async function persistDataMapStaging(params: {
  pharmacyId: string;
  branchId: string;
  fileName: string;
  mime: string;
  mode: 'upload' | 'camera' | 'image';
  fingerprint: string;
  rows: DataMapStagedRow[];
}): Promise<{ reviewId: string | null; revision: number; deduplicated: boolean; error: string | null }> {
  try {
    const sessionRes = await supabase.rpc('datamap_create_session', {
      _pharmacy: params.pharmacyId,
      _branch: params.branchId,
      _name: params.fileName.slice(0, 80),
      _target: 'inventory',
    });
    if (sessionRes.error || !sessionRes.data || typeof sessionRes.data !== 'object') {
      return { reviewId: null, revision: 0, deduplicated: false, error: sessionRes.error?.message ?? 'Could not create DataMap session' };
    }
    const sessionId = String((sessionRes.data as Record<string, unknown>)['id'] ?? '');
    const captureRes = await supabase.rpc('datamap_create_capture', {
      _session: sessionId,
      _name: params.fileName.slice(0, 120),
      _fingerprint: params.fingerprint,
      _mime: params.mime || 'application/octet-stream',
      _mode: params.mode,
      _working: { target: 'inventory', rows: [] } as unknown as Json,
    });
    if (captureRes.error || !captureRes.data || typeof captureRes.data !== 'object') {
      return { reviewId: null, revision: 0, deduplicated: false, error: captureRes.error?.message ?? 'Could not create DataMap capture' };
    }
    const capture = captureRes.data as Record<string, unknown>;
    const reviewId = String(capture['id'] ?? '');
    const revision = Number(capture['work_revision'] ?? 1);
    const existingRows = (capture['working'] as Record<string, unknown> | undefined)?.['rows'];
    if (Array.isArray(existingRows) && existingRows.length > 0) {
      return { reviewId, revision, deduplicated: true, error: null };
    }
    const saveRes = await supabase.rpc('datamap_save', {
      _review: reviewId,
      _expected: revision,
      _working: { target: 'inventory', rows: params.rows } as unknown as Json,
      _reason: 'Automatic DataMap extraction, fill, enrichment, and validation',
    });
    if (saveRes.error) {
      return { reviewId, revision, deduplicated: false, error: saveRes.error.message };
    }
    const nextRev = Number((saveRes.data as Record<string, unknown> | null)?.['work_revision'] ?? revision + 1);
    return { reviewId, revision: nextRev, deduplicated: false, error: null };
  } catch (e) {
    return { reviewId: null, revision: 0, deduplicated: false, error: e instanceof Error ? e.message : 'Staging persistence failed' };
  }
}

/** End-to-end automatic DataMap pipeline: extraction -> mapping -> deterministic fill -> bounded AI enrichment -> validation -> staging persistence. */
export async function runDataMapPipeline(params: {
  pharmacyId: string;
  selectedBranch: WsBranch;
  fileName: string;
  mime: string;
  mode: 'upload' | 'camera' | 'image';
  rawGrid: string[][];
  mergedRanges?: MergedRange[];
  catalogue: EntryRow[];
  references: EntryReferences;
  aiEnabled: boolean;
  deps?: DataMapPipelineDeps;
}): Promise<DataMapPipelineResult> {
  const extracted = extractStructuredGrid(params.rawGrid, params.mergedRanges ?? []);
  if (!extracted.headers.length || !extracted.rows.length) {
    throw new Error('No product rows found in uploaded file.');
  }
  if (extracted.rows.length > 5000) {
    throw new Error('Import no more than 5000 rows at a time.');
  }

  // 1. Deterministic column mapping
  let mapping = deterministicMapHeaders(extracted.headers);
  const notices: string[] = [];

  // 2. Bounded AI column mapping only if unmapped source headers remain
  const mappedSet = new Set(Object.values(mapping).filter(Boolean));
  const hasUnmappedHeaders = extracted.headers.some((h) => !mappedSet.has(h));
  if (params.aiEnabled && hasUnmappedHeaders && params.deps?.aiMapColumns) {
    try {
      const aiRes = await params.deps.aiMapColumns({
        headers: extracted.headers,
        sample: extracted.rows.slice(0, 6).map((r) => r.map((v) => v.slice(0, 300))),
        fields: PRODUCT_FIELDS.map((f) => ({ key: f.key, label: f.label })),
      });
      if (aiRes.error) notices.push(aiRes.error);
      else {
        const used = new Set(Object.values(mapping).filter(Boolean));
        for (const [k, h] of Object.entries(aiRes.mapping)) {
          if (!mapping[k] && h && !used.has(h) && extracted.headers.includes(h)) {
            mapping[k] = h;
            used.add(h);
          }
        }
      }
    } catch {
      notices.push('AI column mapping skipped; deterministic mapping applied.');
    }
  }

  // 3. Deterministic fill (headers, merged cells, tenant catalogue, branch & system defaults, zero preservation)
  let stagedRows = runDeterministicFill({
    extracted,
    mapping,
    catalogue: params.catalogue,
    selectedBranch: params.selectedBranch,
  });

  // 4. Bounded AI descriptive enrichment (only blank approved descriptive fields, max 50 rows)
  if (params.aiEnabled && params.deps?.aiEnrichRows) {
    const candidates = stagedRows
      .map((r, idx) => {
        const missing = Array.from(APPROVED_DESCRIPTIVE_FIELDS).filter((k) => !r.values[k]?.trim());
        if (!r.values['name']?.trim() || !missing.length || r.ambiguous.length > 0) return null;
        return {
          rowIndex: idx,
          name: r.values['name'],
          ...(r.values['generic_name'] ? { generic_name: r.values['generic_name'] } : {}),
          ...(r.values['brand_name'] ? { brand_name: r.values['brand_name'] } : {}),
          ...(r.values['strength'] ? { strength: r.values['strength'] } : {}),
          ...(r.values['dosage_form'] ? { dosage_form: r.values['dosage_form'] } : {}),
          ...(r.values['packaging'] ? { packaging: r.values['packaging'] } : {}),
          missing,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, 50);

    if (candidates.length > 0) {
      try {
        const enrichRes = await params.deps.aiEnrichRows(candidates);
        if (enrichRes.error) notices.push(enrichRes.error);
        if (enrichRes.patches.length > 0) {
          stagedRows = mergeAiSuggestions(stagedRows, enrichRes.patches);
        }
      } catch {
        notices.push('AI enrichment skipped; deterministic fill preserved.');
      }
    }
  }

  // 5. Fill system barcodes only where missing (preserving source barcodes) and validate
  const entryRows = fillBarcodes(stagedRows.map((r) => r.values));
  stagedRows = stagedRows.map((r, i) => {
    const bar = entryRows[i]?.['barcode'] ?? '';
    if (!r.values['barcode'] && bar) {
      return { ...r, values: entryRows[i]!, provenance: { ...r.provenance, barcode: { source: 'system_default' } } };
    }
    return { ...r, values: entryRows[i] ?? r.values };
  });
  const errors = validateEntries('products', entryRows, params.catalogue, params.references);
  const issues = detectImportIssues(entryRows, errors, new Set());

  // 6. Persist DataMap staged results
  const fingerprint = buildUploadFingerprint(
    params.pharmacyId,
    params.selectedBranch.id,
    params.fileName,
    JSON.stringify(extracted.rows.slice(0, 10)),
  );
  const persist = params.deps?.persistStaging ?? persistDataMapStaging;
  const staging = await persist({
    pharmacyId: params.pharmacyId,
    branchId: params.selectedBranch.id,
    fileName: params.fileName,
    mime: params.mime,
    mode: params.mode,
    fingerprint,
    rows: stagedRows,
  });

  return {
    headers: extracted.headers,
    sourceRows: extracted.rows,
    mapping,
    stagedRows,
    entryRows,
    issues,
    reviewId: staging.reviewId,
    stagingError: staging.error,
    aiNotice: notices.length ? notices.join(' ') : null,
    deduplicated: staging.deduplicated,
  };
}