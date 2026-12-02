import { afterEach, describe, expect, it, vi } from "vitest";
import { smartDocCsv, smartDocRequest, smartDocResult, smartDocUrl } from "@/lib/smart-doc";
import { extractMinexa } from "@/lib/smart-doc.server";

const input = {
  pharmacyId: "00000000-0000-4000-8000-000000000001",
  branchId: "00000000-0000-4000-8000-000000000002",
  scraperId: 7,
  urls: ["https://catalogue.example/products"],
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Smart Doc website extraction", () => {
  it("restricts sources to public HTTPS URLs and bounds batches", () => {
    for (const url of [
      "http://catalogue.example",
      "https://localhost",
      "https://127.0.0.1",
      "https://[::1]",
      "https://user:pass@catalogue.example",
      "https://catalogue.local",
      "https://catalogue.example:8080",
    ])
      expect(smartDocUrl.safeParse(url).success).toBe(false);
    expect(smartDocRequest.safeParse(input).success).toBe(true);
    expect(
      smartDocRequest.safeParse({ ...input, urls: Array(11).fill(input.urls[0]) }).success,
    ).toBe(false);
  });
  it("preserves original values, missing cells, complex fields and source evidence", () => {
    expect(
      smartDocResult(
        {
          response: [
            {
              url: input.urls[0],
              results: [
                { name: "Original", price: "1,000", empty: null, details: ["A", "B"] },
                { error: "unavailable" },
              ],
            },
          ],
          meta: { next: "next-page" },
        },
        input.urls,
      ),
    ).toEqual({
      rows: [
        {
          "Source URL": input.urls[0],
          name: "Original",
          price: "1,000",
          empty: "",
          details: '["A","B"]',
        },
      ],
      failedPages: 1,
      next: "next-page",
    });
    expect(() =>
      smartDocResult({ response: [{ url: "https://other.example", results: [] }] }, input.urls),
    ).toThrow("unexpected source");
  });
  it("neutralizes spreadsheet formulas and quotes CSV values", () => {
    expect(smartDocCsv([{ name: "=CMD()", price: "12", notes: 'A,"B"' }])).toContain(
      '"\'=CMD()","12","A,""B"""',
    );
  });
  it("sends the key only to the fixed provider endpoint and returns safe preview data", async () => {
    vi.stubEnv("MINEXA_API_KEY", "test-secret");
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            response: [{ url: input.urls[0], results: [{ name: "Source product" }] }],
          }),
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const result = await extractMinexa(input);
    expect(result.rows[0]?.['name']).toBe("Source product");
    expect(fetch).toHaveBeenCalledWith(
      "https://api.minexa.ai/data/",
      expect.objectContaining({
        redirect: "error",
        headers: { "Content-Type": "application/json", "api-key": "test-secret" },
      }),
    );
    expect(JSON.stringify(result)).not.toContain("test-secret");
  });
  it("does not expose provider bodies or silently retry billable requests", async () => {
    vi.stubEnv("MINEXA_API_KEY", "test-secret");
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response("private-provider-error", { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    await expect(extractMinexa(input)).rejects.toThrow("failed (403)");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
