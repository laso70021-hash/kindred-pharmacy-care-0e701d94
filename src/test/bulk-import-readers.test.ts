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
it.each(["xlsx", "xls"] as const)(
  "preserves three real %s workbook sheets and excludes contacts before enrichment",
  async (format) => {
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
    const bytes = XLSX.write(book, { bookType: format, type: "buffer" });
    const parsed = await parseBulkFile(bytes, "stock." + format, store);
    expect(parsed.sheets.map((s) => s.name)).toEqual(["North", "South", "East"]);
    expect(parsed.sheets[1]?.rows).toEqual([["Stock South", "4"]]);
    expect(JSON.stringify(parsed)).not.toContain("private fixture");
  },
);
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
it("reads real PDF stock text, renders a thin page and normalizes a phone image", async () => {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF();
  doc.text(
    "Stock list: disposable goods and accessories for warehouse receiving. Original product names and purchase prices.",
    10,
    15,
  );
  doc.text("Stock A1   24   120", 10, 35);
  doc.addPage();
  doc.text("Stock A2", 10, 10);
  const images: Uint8Array[] = [];
  const save = async (bytes: Uint8Array, ref: string) => {
    images.push(bytes);
    return ref;
  };
  const parsed = await parseBulkFile(new Uint8Array(doc.output("arraybuffer")), "paper.pdf", save);
  expect(parsed.sources.some((s) => s.text.includes("Stock A1"))).toBe(true);
  expect(parsed.sources.some((s) => s.imagePath)).toBe(true);
  expect(images[0]![0]).toBe(255);
  const image = await parseBulkFile(images[0]!, "phone.jpg", save);
  expect(image.sources[0]?.imagePath).toBeTruthy();
}, 30000);

it.each([
  ["stock.csv", Buffer.from('Name,Qty\n"Stock A, large",4'), "Stock A, large"],
  ["stock.txt", Buffer.from("Name  Qty\nStock A  4"), "Stock A"],
  ["stock.tsv", Buffer.from("\uFEFFName\tQty\nStock A\t4", "utf16le"), "Stock A"],
] as const)("reads %s into editable rows", async (name, bytes, product) => {
  const parsed = await parseBulkFile(bytes, name, store);
  expect(parsed.sheets[0]?.rows).toEqual([[product, "4"]]);
});
