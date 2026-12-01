import { describe, expect, it, vi } from "vitest";
import { completeVerifiedMedicineDetails } from "@/lib/smart-import-reference.server";
import type { EntryRow } from "@/lib/entry-model";
import type { ImportEvidence } from "@/lib/inventory-import";
const staged = (rows: EntryRow[]) => ({
  rows,
  evidence: [] as ImportEvidence[],
  warnings: [] as string[],
});
const response = (value: unknown) => new Response(JSON.stringify(value));
describe("Verified medicine reference completion", () => {
  it("fills exact active ingredient identity with provenance and never changes stock or financial facts", async () => {
    const result = staged([
      {
        name: "Omeprazole (100)",
        generic_name: "Omeprazole (100)",
        cost_price: "9",
        quantity: "1200",
        expiry_date: "",
        is_prescription_required: "",
      },
    ]);
    const request = vi
      .fn()
      .mockResolvedValueOnce(response({ idGroup: { rxnormId: ["7646"] } }))
      .mockResolvedValueOnce(
        response({ properties: { rxcui: "7646", name: "omeprazole", tty: "IN", suppress: "N" } }),
      );
    await completeVerifiedMedicineDetails(result, request);
    expect(request.mock.calls[0]?.[0]).toContain("name=Omeprazole&search=0&allsrc=0");
    expect(result.rows[0]).toMatchObject({
      generic_name: "omeprazole",
      cost_price: "9",
      quantity: "1200",
      expiry_date: "",
      is_prescription_required: "",
    });
    expect(result.evidence[0]?.source).toContain(
      "https://rxnav.nlm.nih.gov/REST/rxcui/7646/properties.json",
    );
  });
  it("refuses ambiguous, inactive and multi-ingredient brand matches", async () => {
    for (const answers of [
      [{ idGroup: { rxnormId: ["1", "2"] } }],
      [
        { idGroup: { rxnormId: ["1"] } },
        { properties: { rxcui: "1", name: "Drug", tty: "IN", suppress: "Y" } },
      ],
      [
        { idGroup: { rxnormId: ["1"] } },
        { properties: { rxcui: "1", name: "Brand", tty: "BN" } },
        {
          relatedGroup: {
            conceptGroup: [
              {
                tty: "IN",
                conceptProperties: [
                  { rxcui: "2", name: "A", tty: "IN" },
                  { rxcui: "3", name: "B", tty: "IN" },
                ],
              },
            ],
          },
        },
      ],
    ]) {
      const result = staged([{ name: "Drug", generic_name: "Drug" }]);
      const request = vi.fn();
      answers.forEach((answer) => request.mockResolvedValueOnce(response(answer)));
      await completeVerifiedMedicineDetails(result, request);
      expect(result.rows[0]?.["generic_name"]).toBe("Drug");
      expect(result.evidence).toEqual([]);
    }
  });
  it("preserves a user-entered identity and fails closed on lookup failures", async () => {
    const result = staged([
      { name: "Drug", generic_name: "Verified elsewhere" },
      { name: "Unlisted medicine" },
    ]);
    const request = vi.fn().mockRejectedValue(new Error("Offline"));
    await completeVerifiedMedicineDetails(result, request);
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.rows[0]?.["generic_name"]).toBe("Verified elsewhere");
    expect(result.rows[1]?.["generic_name"]).toBeUndefined();
    expect(result.warnings).toHaveLength(1);
  });
  it("falls back to exact openFDA label identity when RxNorm is offline, rejecting partial word matches", async () => {
    for (const generic of ["OMEPRAZOLE", "OMEPRAZOLE SODIUM"]) {
      const result = staged([{ name: "Omeprazole (100)", generic_name: "Omeprazole (100)" }]);
      const request = vi
        .fn()
        .mockRejectedValueOnce(new Error("RxNorm timeout"))
        .mockResolvedValueOnce(
          response({
            meta: { results: { total: 500 } },
            results: [{ openfda: { generic_name: [generic], brand_name: ["Other brand"] } }],
          }),
        );
      await completeVerifiedMedicineDetails(result, request);
      expect(result.rows[0]?.["generic_name"]).toBe(
        generic === "OMEPRAZOLE" ? generic : "Omeprazole (100)",
      );
      if (generic === "OMEPRAZOLE")
        expect(result.evidence[0]?.source).toContain("openFDA label with exact full-name match");
    }
  });
});
