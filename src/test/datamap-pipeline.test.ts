import { describe, expect, it, vi } from 'vitest';
import {
  buildUploadFingerprint,
  deterministicMapHeaders,
  extractStructuredGrid,
  mergeAiEnrichment,
  runDeterministicFill,
} from '@/lib/datamap-pipeline';
import { runDataMapPipeline } from '@/lib/datamap-service';
import type { EntryRow } from '@/lib/entry-model';
import type { WsBranch } from '@/lib/pharmacy-types';

const branch: WsBranch = {
  id: 'b-main',
  name: 'Main Branch',
  code: 'MAIN',
  address: '',
  phone: '',
  is_main: true,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
};

const catalogue: EntryRow[] = [
  {
    name: 'Amoxicillin 500mg',
    generic_name: 'Amoxicillin',
    brand_name: 'Amoxil',
    category_name: 'Antibiotics',
    description: 'Broad-spectrum penicillin',
    sku: 'AMX-500',
    barcode: '2900000000015',
    dosage_form: 'capsule',
    strength: '500mg',
    unit_of_measurement: 'capsule',
    packaging: '10x10 blister',
    supplier_name: 'MedSupply TZ',
    is_prescription_required: 'true',
    cost_price: '400',
    selling_price: '600',
    expiry_date: '2028-12-31',
    batch_number: 'OLD-BATCH',
  },
  {
    name: 'Paracetamol',
    generic_name: 'Paracetamol',
    sku: 'PCM-500-A',
    dosage_form: 'tablet',
    strength: '500mg',
    unit_of_measurement: 'tablet',
  },
  {
    name: 'Paracetamol',
    generic_name: 'Paracetamol',
    sku: 'PCM-500-B',
    dosage_form: 'tablet',
    strength: '500mg',
    unit_of_measurement: 'tablet',
  },
];

describe('DataMap pipeline', () => {
  it('extracts document headers and explicit merged cells only within valid scope', () => {
    const grid = [
      ['Supplier: MedSupply TZ'],
      ['Product Name', 'SKU', 'Category', 'Quantity', 'Selling Price'],
      ['Amoxicillin 500mg', 'AMX-500', 'Antibiotics', '0', '650'],
      ['Cefixime 400mg', 'CEF-400', '', '10', '1200'],
    ];
    const extracted = extractStructuredGrid(grid, [
      { startRow: 2, endRow: 3, startCol: 2, endCol: 2 },
    ]);
    expect(extracted.documentHeaders.supplier_name).toBe('MedSupply TZ');
    expect(extracted.rows[1]?.[2]).toBe('Antibiotics');
    expect(extracted.mergedCells.has('1:2')).toBe(true);
  });

  it('preserves explicit zeros, fills descriptive fields from exact catalogue match, and never copies another batch expiry or prices', () => {
    const grid = [
      ['Product Name', 'SKU', 'Quantity', 'Cost Price', 'Selling Price', 'Min Stock Level'],
      ['Amoxicillin 500mg', 'AMX-500', '0', '0', '650', '0'],
    ];
    const extracted = extractStructuredGrid(grid);
    const mapping = deterministicMapHeaders(extracted.headers);
    const staged = runDeterministicFill({ extracted, mapping, catalogue, selectedBranch: branch });
    const row = staged[0]!;

    expect(row.values['quantity']).toBe('0');
    expect(row.values['cost_price']).toBe('0');
    expect(row.values['min_stock_level']).toBe('0');
    expect(row.provenance['quantity']?.source).toBe('source');
    expect(row.values['generic_name']).toBe('Amoxicillin');
    expect(row.provenance['generic_name']?.source).toBe('catalogue_exact');
    // Never copies batch_number or expiry_date from another batch in catalogue
    expect(row.values['batch_number']).toBe('');
    expect(row.values['expiry_date']).toBe('');
  });

  it('flags ambiguous catalogue matches and unresolved required batch fields without inventing values', () => {
    const grid = [
      ['Product Name', 'SKU', 'Unit', 'Selling Price', 'Quantity'],
      ['Paracetamol', 'PCM-NEW', 'tablet', '200', '25'],
    ];
    const extracted = extractStructuredGrid(grid);
    const mapping = deterministicMapHeaders(extracted.headers);
    const staged = runDeterministicFill({ extracted, mapping, catalogue, selectedBranch: branch });
    const row = staged[0]!;

    expect(row.ambiguous).toContain('name');
    expect(row.provenance['name']?.source).toBe('ambiguous');
    expect(row.unresolved).toContain('batch_number');
    expect(row.unresolved).toContain('expiry_date');
    expect(row.values['batch_number']).toBe('');
    expect(row.values['expiry_date']).toBe('');
  });

  it('blocks AI enrichment from modifying protected fields or overwriting source values', () => {
    const grid = [
      ['Product Name', 'SKU', 'Quantity', 'Selling Price', 'Batch Number', 'Expiry Date'],
      ['Ibuprofen 400mg', 'IBU-400', '15', '500', 'B-1', '2029-05-31'],
    ];
    const extracted = extractStructuredGrid(grid);
    const mapping = deterministicMapHeaders(extracted.headers);
    const staged = runDeterministicFill({ extracted, mapping, catalogue: [], selectedBranch: branch });
    const enriched = mergeAiEnrichment(staged, [{
      rowIndex: 0,
      fields: {
        generic_name: 'Ibuprofen',
        unit_of_measurement: 'tablet',
        // Attempted protected field tampering:
        quantity: '999',
        selling_price: '1',
        expiry_date: '2035-01-01',
        batch_number: 'FAKE',
      },
    }]);
    const row = enriched[0]!;
    expect(row.values['generic_name']).toBe('Ibuprofen');
    expect(row.provenance['generic_name']?.source).toBe('ai_enrichment');
    expect(row.values['quantity']).toBe('15');
    expect(row.values['selling_price']).toBe('500');
    expect(row.values['expiry_date']).toBe('2029-05-31');
    expect(row.values['batch_number']).toBe('B-1');
  });

  it('runs full automatic pipeline for OCR/image-extracted rows and persists staged results with fingerprint deduplication', async () => {
    const persistStaging = vi.fn().mockResolvedValue({ reviewId: 'rev-1', revision: 2, deduplicated: false, error: null });
    const aiEnrichRows = vi.fn().mockResolvedValue({
      patches: [{ rowIndex: 0, fields: { generic_name: 'Cetirizine', unit_of_measurement: 'tablet', quantity: '9999' } }],
      error: null,
    });

    const res = await runDataMapPipeline({
      pharmacyId: 'p-1',
      selectedBranch: branch,
      fileName: 'invoice-photo.jpg',
      mime: 'image/jpeg',
      mode: 'camera',
      rawGrid: [
        ['Supplier: AfyaDist'],
        ['Product Name', 'SKU', 'Selling Price', 'Quantity', 'Batch No', 'Expiry Date'],
        ['Cetirizine 10mg', 'CET-10', '300', '40', 'B-2026', '2029-08-31'],
      ],
      catalogue: [],
      references: {},
      aiEnabled: true,
      deps: { aiEnrichRows, persistStaging },
    });

    expect(res.reviewId).toBe('rev-1');
    expect(res.entryRows).toHaveLength(1);
    expect(res.entryRows[0]?.['supplier_name']).toBe('AfyaDist');
    expect(res.entryRows[0]?.['generic_name']).toBe('Cetirizine');
    expect(res.entryRows[0]?.['quantity']).toBe('40');
    expect(res.entryRows[0]?.['branch_code']).toBe('MAIN');
    expect(persistStaging).toHaveBeenCalledTimes(1);
    expect(buildUploadFingerprint('p-1', 'b-main', 'invoice-photo.jpg', 'x')).toBe(
      buildUploadFingerprint('p-1', 'b-main', 'invoice-photo.jpg', 'x'),
    );
    const stagingArg = persistStaging.mock.calls[0]?.[0];
    expect(stagingArg?.rows[0]?.id).toBe('row-1');
    expect(stagingArg?.rows[0]?.values['generic_name']).toBe('Cetirizine');
    expect(stagingArg?.rows[0]?.values['description']).toBe('');
  });
});