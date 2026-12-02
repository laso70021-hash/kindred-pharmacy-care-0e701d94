import { describe, expect, it, vi } from "vitest";
import snapshot from "@/data/tmda-medicines.json";
import {
  completeTmdaDetails,
  mapTmdaMedicine,
  matchTmdaMedicine,
  tmdaCatalogue,
  TMDA_REGISTER_URL,
  type TmdaCatalogue,
  type TmdaMedicine,
} from "@/lib/tmda-reference";
import { fetchTmdaCatalogue, parseTmdaPublications } from "@/lib/tmda-source.server";
import type { EntryRow } from "@/lib/entry-model";
import type { ImportEvidence } from "@/lib/inventory-import";
const medicine = (patch: Partial<TmdaMedicine> = {}): TmdaMedicine => ({
  id: "1",
  brand: "ReferenceBrand",
  generic: "ReferenceIngredient",
  dosageForm: "Tablets",
  activeIngredient: "ReferenceIngredient 20 mg",
  rawStrength: "20",
  manufacturer: "Published manufacturer",
  manufacturerCountry: "TANZANIA",
  authorizationHolder: "Published holder",
  classification: "Human Medicinal Product",
  therapeuticGroup: "Published class",
  physicalDescription: "",
  registrationNumber: "TEST-REFERENCE",
  registrationStatus: "Registered/Compliant",
  registrationValidUntil: "2030-12-31",
  sourceUrl: TMDA_REGISTER_URL,
  ...patch,
});
const catalogue = (medicines: TmdaMedicine[] = [medicine()]): TmdaCatalogue => ({
  version: 1,
  retrievedAt: "2026-12-02T00:00:00Z",
  coverageNote: "",
  registryTotal: medicines.length,
  medicines,
  publications: [],
});
const staged = (rows: EntryRow[]) => ({
  rows,
  evidence: [] as ImportEvidence[],
  warnings: [] as string[],
});
const html =
  '<table><tr><th>SN</th><th>Product Name</th><th>Generic name</th></tr><tr><td>1</td><td><a href="/uploads/files/reference.pdf">Published name</a></td><td>Ingredient 20 mg tablets</td></tr></table>';

describe("TMDA source-backed identity completion", () => {
  it("automatically replaces incorrect descriptive cells using the source-name identity anchor and retains history", () => {
    const original = {
      name: "ReferenceBrand 20mg tablets (100)",
      generic_name: "Wrong ingredient",
      brand_name: "Wrong brand",
      dosage_form: "Gel",
      strength: "400mg",
      description: "Old description",
      quantity: "30",
      cost_price: "10",
      selling_price: "20",
      expiry_date: "",
      batch_number: "SOURCE-BATCH",
      barcode: "SOURCE-CODE",
      unit_of_measurement: "box",
    };
    const result = staged([{ ...original }]);
    completeTmdaDetails(result, catalogue(), "2026-12-02", true);
    expect(result.rows[0]).toMatchObject({
      name: original.name,
      generic_name: "ReferenceIngredient",
      brand_name: "ReferenceBrand",
      dosage_form: "Tablets",
      strength: "20mg",
      quantity: "30",
      cost_price: "10",
      selling_price: "20",
      expiry_date: "",
      batch_number: "SOURCE-BATCH",
      barcode: "SOURCE-CODE",
      unit_of_measurement: "box",
    });
    expect(result.evidence).toContainEqual(
      expect.objectContaining({
        field: "generic_name",
        original: "Wrong ingredient",
        value: "ReferenceIngredient",
      }),
    );
    expect(result.evidence).toContainEqual(
      expect.objectContaining({ field: "description", original: "Old description" }),
    );
    const conflict = staged([{ name: "ReferenceBrand 40mg tablets", generic_name: "Original" }]);
    completeTmdaDetails(conflict, catalogue(), "2026-12-02", true);
    expect(conflict.evidence).toEqual([]);
  });
  it("does not mistake topical pack weight for strength and preserves quantitative combination wording", () => {
    const reference = catalogue([
      medicine({
        brand: "Reference Cream",
        dosageForm: "Cream",
        activeIngredient: "Ingredient A 1% + Ingredient B 0.5%",
      }),
    ]);
    const result = staged([{ name: "Reference Cream30g", strength: "30g" }]);
    completeTmdaDetails(result, reference, "2026-12-02", true);
    expect(result.rows[0]?.["strength"]).toBe("Ingredient A 1% + Ingredient B 0.5%");
  });
  it("matches formatting variants and a brand suffix only when the published strength supports it", () => {
    const reference = catalogue([medicine({ brand: "ReferenceBrand-20" })]);
    expect(
      matchTmdaMedicine({ name: "Reference Brand 20mg tablets" }, reference).candidates,
    ).toHaveLength(1);
    const result = staged([{ name: "Reference Brand 20mg tablets" }]);
    completeTmdaDetails(result, reference, "2026-12-02");
    expect(result.rows[0]?.["brand_name"]).toBe("ReferenceBrand-20");
    expect(
      matchTmdaMedicine({ name: "Reference Brand 40mg tablets" }, reference).candidates,
    ).toHaveLength(0);
    expect(
      matchTmdaMedicine(
        { name: "ReferenceBrand" },
        catalogue([medicine({ brand: "ReferenceBrand-80H" })]),
      ).candidates,
    ).toHaveLength(0);
  });
  it("completes verified descriptive fields with registration provenance and preserves protected values", () => {
    const row = {
      name: "ReferenceBrand 20mg tablets (100)",
      generic_name: "",
      brand_name: "",
      dosage_form: "",
      strength: "",
      description: "",
      cost_price: "",
      selling_price: "50",
      quantity: "25",
      expiry_date: "",
      min_stock_level: "2",
      barcode: "",
      batch_number: "",
      supplier_name: "",
      is_prescription_required: "",
    };
    const result = staged([{ ...row }]);
    completeTmdaDetails(result, catalogue(), "2026-12-02");
    expect(result.rows[0]).toMatchObject({
      generic_name: "ReferenceIngredient",
      brand_name: "ReferenceBrand",
      dosage_form: "Tablets",
      strength: "20mg",
    });
    for (const key of [
      "cost_price",
      "selling_price",
      "quantity",
      "expiry_date",
      "min_stock_level",
      "barcode",
      "batch_number",
      "supplier_name",
      "is_prescription_required",
    ] as const)
      expect(result.rows[0]?.[key]).toBe(row[key]);
    expect(result.rows[0]?.["description"]).toContain("Published manufacturer");
    expect(
      result.evidence.every(
        (change) =>
          change.source.includes("TEST-REFERENCE") && change.source.includes("2026-12-02"),
      ),
    ).toBe(true);
  });
  it("fills only shared facts when strength is ambiguous and never turns a generic query into a brand", () => {
    const ref = catalogue([
      medicine(),
      medicine({ id: "2", activeIngredient: "ReferenceIngredient 40 mg", rawStrength: "40" }),
    ]);
    const result = staged([{ name: "ReferenceBrand", strength: "" }]);
    completeTmdaDetails(result, ref, "2026-12-02");
    expect(result.rows[0]).toMatchObject({
      generic_name: "ReferenceIngredient",
      brand_name: "ReferenceBrand",
      dosage_form: "Tablets",
      strength: "",
    });
    expect(result.rows[0]?.["description"]).toBeUndefined();
    expect(result.warnings.join(" ")).toContain("Only shared");
    const generic = staged([{ name: "ReferenceIngredient" }]);
    completeTmdaDetails(generic, catalogue(), "2026-12-02");
    expect(generic.rows[0]?.["brand_name"]).toBeUndefined();
  });
  it("rejects strength/form conflicts, veterinary ambiguity and expired registrations", () => {
    for (const row of [
      { name: "ReferenceBrand 40mg" },
      { name: "ReferenceBrand", dosage_form: "Cream" },
    ]) {
      const result = staged([row]);
      completeTmdaDetails(result, catalogue(), "2026-12-02");
      expect(result.evidence).toEqual([]);
      expect(result.warnings.join(" ")).toContain("conflicts");
    }
    for (const patch of [
      { classification: "Veterinary Medicinal Product" },
      { registrationValidUntil: "2020-01-01" },
      { registrationStatus: "Unregistered" },
    ]) {
      const result = staged([{ name: "ReferenceBrand" }]);
      completeTmdaDetails(result, catalogue([medicine(patch)]), "2026-12-02");
      expect(result.evidence).toEqual([]);
      expect(result.warnings.length).toBeGreaterThan(0);
    }
    expect(matchTmdaMedicine({ name: "ReferenceBran" }, catalogue()).candidates).toEqual([]);
  });
  it("never overwrites supplied descriptive facts and flags a conflicting generic identity", () => {
    const original = {
      name: "ReferenceBrand",
      generic_name: "Different supplied ingredient",
      strength: "20mg",
      description: "Original description",
    };
    const result = staged([{ ...original }]);
    completeTmdaDetails(result, catalogue(), "2026-12-02");
    expect(result.rows[0]).toMatchObject(original);
    expect(result.warnings.join(" ")).toContain("generic name differs");
  });
  it("keeps registration validity separate from stock expiry and does not infer units from bare strengths", () => {
    const item = mapTmdaMedicine({
      reg_product_id: 7,
      brand_name: "Published",
      generic_name: "Ingredient",
      product_strength: 100,
      app_expiry_Date: "2029-01-01 00:00:00",
      expiry_date: "2035-01-01",
      barcode: "untrusted",
      created_by: "private",
    });
    expect(item.registrationValidUntil).toBe("2029-01-01");
    expect(item).not.toHaveProperty("expiry_date");
    expect(item).not.toHaveProperty("created_by");
    const result = staged([{ name: "Published", strength: "" }]);
    completeTmdaDetails(
      result,
      catalogue([{ ...item, registrationStatus: "Registered/Compliant" }]),
      "2026-12-02",
    );
    expect(result.rows[0]?.["strength"]).toBe("");
  });
});

describe("TMDA source synchronization and reference coverage", () => {
  it("imports official publication links only and detects source format failures", () => {
    expect(parseTmdaPublications(html)).toEqual([
      {
        product: "Published name",
        generic: "Ingredient 20 mg tablets",
        kind: "SmPC",
        url: "https://www.tmda.go.tz/uploads/files/reference.pdf",
      },
    ]);
    expect(() =>
      parseTmdaPublications(
        html.replace("/uploads/files/reference.pdf", "https://untrusted.example/reference.pdf"),
      ),
    ).toThrow("format changed");
  });
  it("fetches every registry page and reports an upstream count discrepancy instead of fabricating records", async () => {
    const request = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (!url.includes("publicaccess/")) return new Response(html);
      const skip = Number(new URL(url).searchParams.get("skip"));
      return new Response(
        JSON.stringify({
          success: true,
          totalCount: 501,
          data:
            skip === 0
              ? Array.from({ length: 500 }, (_, id) => ({
                  reg_product_id: id + 1,
                  brand_name: `Source-${id}`,
                }))
              : [],
        }),
      );
    });
    const result = await fetchTmdaCatalogue(request as typeof fetch);
    expect(result.medicines).toHaveLength(500);
    expect(result.registryTotal).toBe(501);
    expect(result.coverageNote).toContain("completeness is not asserted");
    expect(request).toHaveBeenCalledTimes(3);
  });
  it("ships actual retrieved public records, unique source IDs and linked official publications", () => {
    const result = tmdaCatalogue.parse(snapshot);
    expect(result.medicines.length).toBeGreaterThan(5000);
    expect(result.publications.length).toBeGreaterThan(900);
    expect(new Set(result.medicines.map((item) => item.id)).size).toBe(result.medicines.length);
    expect(result.medicines.every((item) => item.sourceUrl === TMDA_REGISTER_URL)).toBe(true);
  });
});
