import { expect, it } from "vitest";
import { statementBounds, statementCsv, type CustomerStatement } from "@/lib/customer-statement";
it("uses inclusive business calendar dates and handles timezone changes", () => {
  expect(statementBounds("2026-12-09", "2026-12-09", "Africa/Dar_es_Salaam")).toEqual({
    from: "2026-12-08T21:00:00Z",
    to: "2026-12-09T21:00:00Z",
  });
  expect(statementBounds("2026-03-08", "2026-03-08", "America/New_York")).toEqual({
    from: "2026-03-08T05:00:00Z",
    to: "2026-03-09T04:00:00Z",
  });
  expect(() => statementBounds("2026-12-10", "2026-12-09", "UTC")).toThrow(/start date/);
});
it("exports every statement entry and prevents spreadsheet formulas in references", () => {
  const data = {
    issuer: { name: "Issuer" },
    customer: { name: "Customer", id: "customer" },
    generated_at: "2026-12-09",
    opening: 10,
    closing: -50,
    debits: 150,
    credits: 210,
    entries: Array.from({ length: 30 }, (_, i) => ({
      at: "2026-12-09T00:00:00Z",
      kind: "Payment",
      reference: i === 29 ? '=HYPERLINK("x")' : String(i),
      order_number: "ORDER",
      debit: 0,
      credit: 7,
      balance: 3 - i * 7,
    })),
  } as CustomerStatement;
  const csv = statementCsv(data);
  expect(csv.split("\r\n")).toHaveLength(36);
  expect(csv).toContain("'=HYPERLINK");
  expect(csv).toContain("Closing balance");
  expect(csv).toContain('"-50"');
});
