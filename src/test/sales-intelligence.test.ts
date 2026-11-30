import { describe, it, expect } from "vitest";
import {
  calculateIntelligence,
  reportBucket,
  type IntelligenceSource,
  type IntelligenceSale,
  type IntelligenceItem,
  type IntelligenceShift,
} from "@/lib/sales-intelligence";
const filters = { starts_on: "2026-11-01", ends_on: "2026-11-30", grouping: "day" as const };
const item = (override: Partial<IntelligenceItem> = {}): IntelligenceItem => ({
  id: "line",
  product_id: "product",
  name: "Test product",
  quantity: 2,
  unit_price: 100,
  total: 200,
  unit_cost: 40,
  classification: "medicine",
  unit_multiplier: 1,
  base_unit: "tablet",
  category_id: "category",
  category: "Recorded category",
  group: "Recorded dosage form",
  historical_attributes: false,
  ...override,
});
const sale = (override: Partial<IntelligenceSale> = {}): IntelligenceSale => ({
  id: "sale",
  branch_id: "branch",
  branch_name: "Test branch",
  employee_id: "employee",
  employee_name: "Test employee",
  avatar_url: null,
  shift_id: "shift",
  created_at: "2026-11-10T09:00:00Z",
  local_at: "2026-11-10T12:00:00",
  channel: "pos",
  status: "paid",
  subtotal: 200,
  discount: 20,
  tax: 0,
  total: 180,
  items: [item()],
  ...override,
});
const source = (sales: IntelligenceSale[]): IntelligenceSource => ({
  business: { id: "business", name: "Unit test", business_type: "pharmacy", currency: "TZS" },
  timezone: "Africa/Dar_es_Salaam",
  as_of: "2026-11-30T12:00:00Z",
  scope: { branch_id: null, branch_ids: ["branch"], organization: true, profit: true },
  sales,
  shifts: [],
  staff: [],
  targets: [],
  expenses: [],
  coverage: { partial_refunds_recorded: true },
});
describe("authoritative sales intelligence calculations", () => {
  it("separates AMP and ATV, net discounts and historical cost", () => {
    const r = calculateIntelligence(source([sale()]), filters);
    expect(r.metrics).toMatchObject({
      revenue: 180,
      transactions: 1,
      amp: 90,
      atv: 180,
      app: 90,
      profit: 100,
      units: 2,
    });
    expect(r.groups[0]?.value).toBe(180);
    expect(r.channels[0]?.id).toBe("pos");
    expect(r.categories[0]?.value).toBe(1);
  });
  it("calculates weighted top-three AMP from combined revenue and quantities", () => {
    const a = sale({
      id: "a",
      employee_id: "a",
      items: [item({ quantity: 10, unit_price: 10, total: 100, unit_cost: 1 })],
      subtotal: 100,
      discount: 0,
      total: 100,
    });
    const b = sale({
      id: "b",
      employee_id: "b",
      items: [item({ quantity: 1, total: 100, unit_price: 100, unit_cost: 1 })],
      subtotal: 100,
      discount: 0,
      total: 100,
    });
    const r = calculateIntelligence(source([a, b]), filters);
    expect(r.top_three.amp).toBeCloseTo(200 / 11);
    expect(r.top_three.amp).not.toBe(55);
    expect(r.employees.map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("allocates indivisible cents without losing revenue across categories", () => {
    const s = sale({
      subtotal: 3,
      discount: 2.99,
      total: 0.01,
      items: [
        item({ id: "a", product_id: "a", quantity: 1, total: 1, group: "A" }),
        item({ id: "b", product_id: "b", quantity: 1, total: 1, group: "B" }),
        item({ id: "c", product_id: "c", quantity: 1, total: 1, group: "C" }),
      ],
    });
    const r = calculateIntelligence(source([s]), filters);
    expect(r.metrics.revenue).toBe(0.01);
    expect(r.groups.reduce((n, x) => n + x.value, 0)).toBe(0.01);
  });
  it("allocates invoice discounts before category filtering and excludes VAT", () => {
    const s = sale({
      subtotal: 200,
      discount: 20,
      tax: 32.4,
      total: 212.4,
      items: [
        item({ id: "a", quantity: 1, total: 100, category_id: "a" }),
        item({ id: "b", quantity: 1, total: 100, category_id: "b" }),
      ],
    });
    const r = calculateIntelligence(source([s]), { ...filters, category_ids: ["a"] });
    expect(r.metrics.revenue).toBe(90);
    expect(r.metrics.transactions).toBe(1);
    expect(r.expenses).toBeNull();
  });
  it("handles recorded partial refunds and full refunds without double subtraction", () => {
    const partial = sale({ items: [item({ refunded_quantity: 1, refund_net: 90 })] });
    expect(calculateIntelligence(source([partial]), filters).metrics).toMatchObject({
      revenue: 90,
      units: 1,
      profit: 50,
      amp: 90,
    });
    const full = sale({ ...partial, status: "refunded" });
    const r = calculateIntelligence(source([full]), filters);
    expect(r.metrics.revenue).toBe(0);
    expect(r.metrics.units).toBe(0);
    expect(r.categories).toHaveLength(0);
  });
  it("never substitutes current product costs, medicine classes or guessed channels", () => {
    const legacy = sale({
      shift_id: null,
      channel: "unclassified",
      items: [
        item({
          classification: "unknown",
          unit_cost: null,
          unit_multiplier: null,
          base_unit: null,
          historical_attributes: true,
        }),
      ],
    });
    const r = calculateIntelligence(source([legacy]), filters);
    expect(r.metrics.revenue).toBe(180);
    expect(r.metrics.amp).toBeNull();
    expect(r.metrics.profit).toBeNull();
    expect(r.employees).toHaveLength(0);
    expect(r.unassigned_revenue).toBe(180);
    expect(r.channels[0]?.id).toBe("unclassified");
  });
  it("does not count cancelled, void or unrecognized pending sales", () => {
    const r = calculateIntelligence(
      source([
        sale({ id: "a", status: "cancelled" }),
        sale({ id: "b", status: "void" }),
        sale({ id: "c", status: "pending" }),
      ]),
      filters,
    );
    expect(r.metrics.transactions).toBe(0);
    expect(r.metrics.amp).toBeNull();
  });
  it("keeps categories as distinct product lines rather than double-counted transactions", () => {
    const s = sale({
      items: [
        item({ id: "batch-a", quantity: 1, total: 100 }),
        item({ id: "batch-b", quantity: 1, total: 100 }),
      ],
    });
    const r = calculateIntelligence(source([s]), filters);
    expect(r.metrics.transactions).toBe(1);
    expect(r.categories[0]?.value).toBe(1);
  });
  it("uses recorded quantities for AMP and keeps normalized product-unit metrics separate", () => {
    const r = calculateIntelligence(
      source([sale({ items: [item({ unit_multiplier: 10 })] })]),
      filters,
    );
    expect(r.metrics.amp).toBe(90);
    expect(r.metrics.app).toBe(9);
    const mixed = sale({
      items: [
        item({ id: "a", quantity: 1, total: 100 }),
        item({ id: "b", quantity: 1, total: 100, base_unit: "ml" }),
      ],
    });
    expect(calculateIntelligence(source([mixed]), filters).metrics.amp).toBe(90);
  });
  it("uses legacy linked classifications without conversion metadata and excludes unknown or non-medicine lines", () => {
    const legacy = sale({
      subtotal: 300,
      discount: 0,
      tax: 0,
      total: 300,
      items: [
        item({
          id: "medicine",
          quantity: 2,
          total: 200,
          historical_attributes: true,
          unit_multiplier: null,
          base_unit: null,
        }),
        item({ id: "unknown", quantity: 1, total: 50, classification: "unknown" }),
        item({ id: "other", quantity: 1, total: 50, classification: "other" }),
      ],
    });
    const result = calculateIntelligence(source([legacy]), filters);
    expect(result.metrics.revenue).toBe(300);
    expect(result.metrics.amp).toBe(100);
    expect(result.metrics.medicine_units).toBe(2);
    expect(result.top_three.amp).toBe(100);
    expect(result.warnings.join(" ")).toContain("linked product/category");
    expect(result.warnings.join(" ")).toContain("Unclassified product lines are excluded");
  });
  it("uses chronological day/week/quarter buckets and complete zero-sale days", () => {
    expect(reportBucket("2026-11-01T00:00:00", "week")).toBe("2026-10-26");
    expect(reportBucket("2026-11-01T00:00:00", "quarter")).toBe("2026 Q4");
    const r = calculateIntelligence(source([sale()]), filters);
    expect(r.trend).toHaveLength(30);
    expect(r.trend[0]).toMatchObject({ key: "2026-11-01", revenue: 0 });
    expect(r.trend[9]?.revenue).toBe(180);
  });
  it("does not invent break allocation for clipped overnight working hours", () => {
    const src = source([sale()]);
    src.shifts = [
      {
        id: "shift",
        user_id: "employee",
        started_at: "2026-10-31T18:00:00Z",
        ended_at: "2026-11-01T03:00:00Z",
        break_seconds: 1800,
        break_started_at: null,
      } as IntelligenceShift,
    ];
    const r = calculateIntelligence(src, filters);
    expect(r.employees[0]?.hours).toBeNull();
    expect(r.employees[0]?.revenue_per_hour).toBeNull();
  });
  it("clips attendance using the branch timezone instead of the organization timezone", () => {
    const src = source([sale()]);
    src.shifts = [
      {
        id: "shift",
        user_id: "employee",
        timezone: "America/New_York",
        started_at: "2026-11-01T02:00:00Z",
        ended_at: "2026-11-01T07:00:00Z",
        break_seconds: 0,
        break_started_at: null,
      } as IntelligenceShift,
    ];
    const r = calculateIntelligence(src, filters);
    // November 1 begins at 04:00 UTC in New York; DST ends during this shift.
    expect(r.employees[0]?.hours).toBe(3);
  });
  it("continues ranking through actual attendance employees with zero linked sales and uses profile photos", () => {
    const src = source([sale()]);
    src.shifts = ["employee", "zero-a", "zero-b", "zero-c"].map(
      (user_id, index) =>
        ({
          id: `attendance-${index}`,
          user_id,
          branch_id: "branch",
          employee_name: user_id,
          started_at: "2026-11-10T05:00:00Z",
          ended_at: "2026-11-10T13:00:00Z",
          break_seconds: 0,
          break_started_at: null,
        }) as IntelligenceShift,
    );
    src.staff = [
      {
        id: "zero-c",
        name: "Profile name",
        avatar_url: "https://example.test/profile.png",
        role: "cashier",
        branch_ids: [],
        branch_id: "branch",
      },
    ];
    const r = calculateIntelligence(src, filters);
    expect(r.employees.map((person) => person.rank)).toEqual([1, 2, 3, 4]);
    expect(r.employees[3]).toMatchObject({
      id: "zero-c",
      name: "Profile name",
      avatar_url: "https://example.test/profile.png",
      revenue: 0,
      transactions: 0,
      hours: 8,
    });
    expect(r.top_three.revenue).toBe(180);
    expect(
      calculateIntelligence(src, { ...filters, employee_ids: ["employee"] }).employees,
    ).toHaveLength(1);
    expect(
      calculateIntelligence(src, { ...filters, branch_id: "other-branch" }).employees,
    ).toHaveLength(0);
  });
  it("handles zero denominators and disallows unreliable monetary magnitudes", () => {
    const r = calculateIntelligence(source([]), filters);
    expect(r.metrics.amp).toBeNull();
    expect(r.metrics.atv).toBeNull();
    expect(r.employees).toHaveLength(0);
    expect(JSON.stringify(r)).not.toContain("NaN");
    expect(() =>
      calculateIntelligence(source([sale({ total: Number.MAX_SAFE_INTEGER })]), filters),
    ).toThrow("precision");
  });
});
