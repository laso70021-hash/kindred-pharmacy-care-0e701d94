import { describe, expect, it } from "vitest";
import {
  chunkDocument,
  documentAnalysisSchema,
  productProposalSchema,
  safeCsvValue,
  validateDocumentAnalysis,
  validateProductProposal,
} from "@/lib/covlo-documents";
import { readCovloDocument } from "@/lib/covlo-document-reader";
import { VoiceTurnDetector, voiceWav } from "@/lib/covlo-voice";
import * as XLSX from "xlsx";

const proposal = () =>
  productProposalSchema.parse({
    existing_product_id: null,
    source_name: "Medicine A (100)",
    name: "Medicine A",
    sku: "MED-A",
    generic_name: null,
    brand_name: null,
    dosage_form: null,
    strength: null,
    unit_of_measurement: "BOX",
    packaging: "100",
    category_name: null,
    quantity: 2,
    cost_price: 100,
    selling_price: null,
    batch_number: null,
    expiry_date: null,
    source_refs: ["row-1"],
    suggested_fields: [],
    issues: [],
  });
const analysis = () =>
  documentAnalysisSchema.parse({
    document_type: "inventory",
    summary: "Review",
    rows: [proposal()],
    prescriptions: [],
    ignored: [],
    warnings: [],
  });
describe("Covlo document provenance and confirmation readiness", () => {
  it("keeps every source across bounded chunks, including differently named columns", () => {
    const input = Array.from({ length: 150 }, (_, i) => ({
      ref: `sheet-2:row-${i}`,
      text: JSON.stringify({ Article: `Medicine ${i}`, UOM: "BOX", Rate: i }),
    }));
    const chunks = chunkDocument(input);
    expect(chunks.length).toBe(6);
    expect(chunks.flatMap((c) => c.sources)).toEqual(input);
  });
  it("rejects missing and invented source references", () => {
    expect(() =>
      validateDocumentAnalysis(analysis(), new Set(["row-1", "row-2"]), "inventory"),
    ).toThrow("not accounted");
    expect(() => validateDocumentAnalysis(analysis(), new Set(["row-2"]), "inventory")).toThrow(
      "outside",
    );
    const value = analysis();
    value.ignored = [{ source_ref: "row-2", reason: "Grand total, not a product" }];
    expect(
      validateDocumentAnalysis(value, new Set(["row-1", "row-2"]), "inventory").rows,
    ).toHaveLength(1);
  });
  it("accepts sales and valuation report analysis but never inventory proposals inside a report", () => {
    for (const type of ["sales_report", "stock_valuation", "financial_report"]) {
      const value = {
        ...analysis(),
        document_type: type,
        rows: [],
        ignored: [{ source_ref: "row-1", reason: "Report data only" }],
      };
      expect(validateDocumentAnalysis(value, new Set(["row-1"]), "inventory").rows).toEqual([]);
      expect(validateDocumentAnalysis(value, new Set(["row-1"]), "general").document_type).toBe(
        type,
      );
      expect(() =>
        validateDocumentAnalysis({ ...value, rows: [proposal()] }, new Set(["row-1"]), "general"),
      ).toThrow("mixed");
    }
  });
  it("does not substitute purchase cost for selling price or invent expiry and batch details", () => {
    const row = proposal();
    expect(validateProductProposal(row, false)).toEqual(["Selling price"]);
    row.selling_price = 130;
    expect(validateProductProposal(row, false)).toEqual([]);
    expect(validateProductProposal(row, true)).toEqual(["Batch number", "Verified expiry date"]);
    expect(row.quantity).toBe(2); // BOX(100) is not permission to multiply stock.
  });
  it("rejects mixed prescription/product output and unsupported privileged fields", () => {
    expect(() =>
      validateDocumentAnalysis(
        { ...analysis(), document_type: "prescription" },
        new Set(["row-1"]),
        "inventory",
      ),
    ).toThrow("matching");
    expect(() =>
      productProposalSchema.parse({ ...proposal(), pharmacy_id: "another-tenant" }),
    ).toThrow();
  });
  it("rejects impossible calendar dates rather than accepting JavaScript date rollover", () => {
    const row = proposal();
    row.selling_price = 150;
    row.batch_number = "QA";
    row.expiry_date = "2027-02-31";
    expect(validateProductProposal(row, true)).toContain("Verified expiry date");
  });
  it("protects corrected CSV exports from spreadsheet formula injection", () => {
    expect(safeCsvValue('=WEBSERVICE("secret")')).toBe('"\'=WEBSERVICE(""secret"")"');
    expect(safeCsvValue("normal, text")).toBe('"normal, text"');
  });
  it("reads every worksheet, preserves original row numbers and flags formulas without cached results", async () => {
    const book = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Article", "UOM", "Qty", "Rate"],
      ["A", "BOX", 2, 100],
      ["B", "BOT", 3, 200],
    ]);
    sheet["E3"] = { t: "n", f: "D3*1.2" };
    sheet["!ref"] = "A1:E3";
    XLSX.utils.book_append_sheet(book, sheet, "Different labels");
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.aoa_to_sheet([
        ["Product", "Price"],
        ["C", 500],
      ]),
      "Another branch",
    );
    const buffer = XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const file = {
      name: "mixed.xlsx",
      size: buffer.byteLength,
      arrayBuffer: async () => buffer,
    } as File;
    const doc = await readCovloDocument(file);
    expect(doc.pages).toBe(2);
    expect(doc.sourceCount).toBe(5);
    const all = doc.chunks.flatMap((c) => c.sources);
    expect(all.find((x) => x.ref === "sheet-1:row-3")?.text).toContain(
      "formula result unavailable",
    );
    expect(all.find((x) => x.ref === "sheet-2:row-2")?.text).toContain("500");
  });
});
describe("hands-free microphone turns", () => {
  it("encodes actual mono PCM headers and downsamples microphone audio", () => {
    const bytes = voiceWav(new Float32Array(48000).fill(0.25), 48000);
    const view = new DataView(bytes.buffer as ArrayBuffer);
    expect(bytes.length).toBe(32044);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getInt16(44, true)).toBe(8192);
  });
  it("starts a turn after sustained speech, ends after silence and ignores brief noise", () => {
    const starts: number[] = [],
      turns: Float32Array[] = [];
    const detector = new VoiceTurnDetector(
      16000,
      () => starts.push(1),
      (v) => turns.push(v),
    );
    for (let i = 0; i < 20; i++) detector.push(new Float32Array(160));
    detector.push(new Float32Array(160).fill(0.3));
    for (let i = 0; i < 90; i++) detector.push(new Float32Array(160));
    expect(starts).toHaveLength(0);
    for (let i = 0; i < 40; i++) detector.push(new Float32Array(160).fill(0.1));
    for (let i = 0; i < 90; i++) detector.push(new Float32Array(160));
    expect(starts).toHaveLength(1);
    expect(turns).toHaveLength(1);
  });
});
