import { describe, it, expect, vi, afterEach } from "vitest";
import {
  forecastRevenue,
  inventoryRisks,
  calculateScenario,
  tzDay,
} from "@/lib/covlo-intelligence";
import { readCovloStream } from "@/lib/covlo-client";
import { executeCovloTool } from "@/lib/covlo-tools.server";

afterEach(() => vi.unstubAllGlobals());
describe("Covlo deterministic analysis", () => {
  it("does not forecast sparse history and uses complete days in East Africa time", () => {
    expect(forecastRevenue([], "2026-11-25", new Date("2026-11-27T12:00:00Z")).available).toBe(
      false,
    );
    expect(tzDay("2026-11-26T22:00:00Z")).toBe("2026-11-27");
    const days = Array.from({ length: 28 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 9, 30 + i)).toISOString().slice(0, 10),
      revenue: 100,
    }));
    const result = forecastRevenue(
      [...days, { date: "2026-11-27", revenue: 999999 }],
      "2026-10-01",
      new Date("2026-11-27T12:00:00Z"),
    );
    expect(result).toMatchObject({
      available: true,
      expected: 700,
      lower: 700,
      upper: 700,
      historicalDays: 28,
    });
  });
  it("excludes expired stock and withholds demand predictions without sufficient history", () => {
    const products = [{ id: "p", name: "Medicine", min_stock_level: 5 }];
    const batches = [
      { product_id: "p", quantity: 100, expiry_date: "2026-11-01" },
      { product_id: "p", quantity: 3, expiry_date: "2026-12-01" },
    ];
    expect(
      inventoryRisks(products, batches, { p: 60 }, 30, new Date("2026-11-27T12:00:00Z"))[0],
    ).toMatchObject({
      usableStock: 3,
      expiredUnits: 100,
      lowStock: true,
      daysUntilStockout: 1,
      suggested30DayUnits: 57,
    });
    expect(
      inventoryRisks(products, batches, {}, 0, new Date("2026-11-27T12:00:00Z"))[0]
        ?.suggested30DayUnits,
    ).toBeNull();
  });
  it("calculates scenarios without eval and rejects invalid numbers", () => {
    expect(calculateScenario("percentage", [20, 80])).toBe(25);
    expect(() => calculateScenario("percentage", [1, 0])).toThrow();
    expect(() => calculateScenario("multiply", [Infinity, 2])).toThrow();
  });
});
describe("Covlo safe tool execution", () => {
  it("never grants data access from model tool arguments", async () => {
    expect(
      await executeCovloTool("read_business_facts", { section: "finance" }, {}, []),
    ).toHaveProperty("unavailable");
    await expect(
      executeCovloTool(
        "read_business_facts",
        { section: "sales", pharmacyId: "another-tenant" },
        {},
        [],
      ),
    ).rejects.toThrow();
    await expect(
      executeCovloTool("run_sql", { sql: "select * from patients" }, {}, []),
    ).rejects.toThrow();
  });
  it("uses a fixed medicine host and returns unavailable instead of inventing a reference", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ data: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(
      await executeCovloTool("medicine_reference", { medicine: "amoxicillin" }, {}, []),
    ).toHaveProperty("available", false);
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/^https:\/\/dailymed\.nlm\.nih\.gov\//);
    await expect(
      executeCovloTool("medicine_reference", { medicine: "https://evil.example/" }, {}, []),
    ).rejects.toThrow();
  });
});
describe("Covlo streaming transport", () => {
  it("handles split UTF-8 chunks and requires a completed answer", async () => {
    const bytes = new TextEncoder().encode(
      JSON.stringify({ type: "text", text: "Dawa nzuri ✓" }) +
        "\n" +
        JSON.stringify({ type: "done", sources: [] }) +
        "\n",
    );
    const events: unknown[] = [];
    const stream = new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += 3) c.enqueue(bytes.slice(i, i + 3));
        c.close();
      },
    });
    await readCovloStream(stream, (e) => events.push(e));
    expect(events[0]).toEqual({ type: "text", text: "Dawa nzuri ✓" });
    await expect(
      readCovloStream(
        new ReadableStream({
          start(c) {
            c.close();
          },
        }),
        () => {},
      ),
    ).rejects.toThrow("Connection interrupted");
  });
});
