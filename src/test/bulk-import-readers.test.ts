// @vitest-environment node
import { expect, it, vi, afterEach } from "vitest";
import * as XLSX from "xlsx";
import { parseBulkFile, scanBulkFile } from "../lib/bulk-import-parse.server";
const store = async () => {
  throw Error("Unexpected image");
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("preserves three real workbook sheets and excludes contacts before enrichment", async () => {
  const book = XLSX.utils.book_new();
  for (const name of ["North", "South", "East"])
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.aoa_to_sheet([
        ["Name", "Qty", "Patient phone"],
        ["Stock " + name, "4", "private fixture"],
      ]),
      name,
    );
  const bytes = XLSX.write(book, { bookType: "xlsx", type: "buffer" });
  const parsed = await parseBulkFile(bytes, "stock.xlsx", store);
  expect(parsed.sheets.map((s) => s.name)).toEqual(["North", "South", "East"]);
  expect(parsed.sheets[1]?.rows).toEqual([["Stock South", "4"]]);
  expect(JSON.stringify(parsed)).not.toContain("private fixture");
});
it("rejects mismatched binary formats and a missing or negative scanner verdict", async () => {
  const bytes = new TextEncoder().encode("not a spreadsheet");
  await expect(parseBulkFile(bytes, "stock.xlsx", store)).rejects.toThrow("contents");
  vi.stubEnv("BULK_IMPORT_SCAN_URL", "");
  await expect(scanBulkFile(bytes)).rejects.toThrow("not configured");
  vi.stubEnv("BULK_IMPORT_SCAN_URL", "https://scanner.test/scan");
  vi.stubEnv("BULK_IMPORT_SCAN_TOKEN", "fixture");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ clean: false })),
  );
  await expect(scanBulkFile(bytes)).rejects.toThrow("security scan");
});
