import { describe, expect, it } from "vitest";
import {
  continuityOperationId,
  continuitySaleInput,
  isContinuityOperation,
  newOperationBackend,
} from "@/lib/continuity";
const id = "00000000-0000-8000-8000-000000000001";
const fixture = {
  id,
  actorId: "00000000-0000-4000-8000-000000000001",
  pharmacyId: "00000000-0000-4000-8000-000000000002",
  branchId: "00000000-0000-4000-8000-000000000003",
  capturedAt: "2026-12-03T10:00:00Z",
  payload: {
    items: [{ product_id: "00000000-0000-4000-8000-000000000004", quantity: 1, unit_price: 0 }],
    method: "cash",
  },
};
describe("continuity routing contract", () => {
  it("uses a distinct UUID namespace for newly coordinated sales", () => {
    const generated = continuityOperationId();
    expect(isContinuityOperation(generated)).toBe(true);
    expect(continuitySaleInput.parse({ ...fixture, id: generated }).id).toBe(generated);
  });
  it("never promotes legacy transactions whose Supabase outcome may be unknown", () => {
    const legacy = fixture.actorId;
    expect(newOperationBackend(legacy, false)).toBe("supabase");
    expect(newOperationBackend(legacy, true)).toBe("supabase");
    expect(newOperationBackend(id, true)).toBe("supabase");
    expect(newOperationBackend(id, false)).toBe("cloudhike");
  });
  it("preserves zero prices and omitted legacy fields without changing retry fingerprints", () => {
    const parsed = continuitySaleInput.parse(fixture);
    expect(parsed.payload.items[0]?.unit_price).toBe(0);
    expect(parsed.payload).not.toHaveProperty("discount");
    expect(parsed.payload).not.toHaveProperty("reference");
  });
  it("refuses invalid quantities, non-finite prices and unrecognized request fields", () => {
    for (const quantity of [0, -1, 1.5, 1_000_001])
      expect(() =>
        continuitySaleInput.parse({
          ...fixture,
          payload: { ...fixture.payload, items: [{ ...fixture.payload.items[0], quantity }] },
        }),
      ).toThrow();
    for (const unit_price of [NaN, Infinity, -1])
      expect(() =>
        continuitySaleInput.parse({
          ...fixture,
          payload: { ...fixture.payload, items: [{ ...fixture.payload.items[0], unit_price }] },
        }),
      ).toThrow();
    expect(() => continuitySaleInput.parse({ ...fixture, backend: "cloudhike" })).toThrow();
  });
});
