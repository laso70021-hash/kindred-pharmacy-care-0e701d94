import { ENTRY_MODELS, type EntryRow } from "./entry-model";
import { HEADER_ALIASES, normalizeImportValue } from "./import-normalize";
import { reportDocumentType } from "./document-classification";
const key = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Parse recognizable spreadsheet tables in code; unfamiliar layouts fall back to document AI. */
export function mapSmartTable(grid: unknown[][]): EntryRow[] | null {
  if (
    reportDocumentType(
      grid
        .slice(0, 12)
        .map((row) => row.join(" "))
        .join("\n"),
    )
  )
    return null;
  const header = grid[0]?.map((value) => String(value ?? "")) ?? [];
  const mapping = header.map((label) => {
    const exact = ENTRY_MODELS.products.fields.find(
      (field) => field.key === label.trim().toLowerCase(),
    );
    if (exact) return exact;
    const matches = ENTRY_MODELS.products.fields.filter((field) =>
      [field.key, field.label, ...(HEADER_ALIASES[field.key] ?? [])].some(
        (value) => key(value) === key(label),
      ),
    );
    return matches.length === 1 ? matches[0]! : null;
  });
  const fields = mapping.filter((field) => field !== null);
  if (!fields.some((field) => field.key === "name") || fields.length < 3) return null;
  if (new Set(fields.map((field) => field.key)).size !== fields.length) return null;
  return grid
    .slice(1)
    .filter((row) =>
      row.some((value) => value !== null && value !== undefined && String(value).trim()),
    )
    .map((cells) => {
      const row: EntryRow = {};
      mapping.forEach((field, index) => {
        if (field) {
          const value = String(cells[index] ?? "");
          if (field.type === "boolean") {
            const flags: Record<string, string> = {
              true: "true",
              false: "false",
              yes: "true",
              no: "false",
              "1": "true",
              "0": "false",
            };
            row[field.key] = flags[value.trim().toLowerCase()] ?? value.trim();
            return;
          }
          row[field.key] =
            field.key === "expiry_date" ? value.trim() : normalizeImportValue(field, value);
        }
      });
      return row;
    });
}
export async function readSmartTable(file: File): Promise<EntryRow[] | null> {
  if(reportDocumentType(file.name))return null;
  if (!/\.(csv|tsv|xlsx|xls|xlsm|xlsb|ods)$/i.test(file.name)) return null;
  if (file.size > 12 * 1024 * 1024) throw new Error("Choose a file up to 12 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { validateOfficeArchive } = await import("./covlo-document-reader");
  validateOfficeArchive(bytes);
  const XLSX = await import("xlsx");
  const book = XLSX.read(bytes, { type: "array", cellDates: false });
  const rows: EntryRow[] = [];
  for (const name of book.SheetNames) {
    const grid = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name]!, {
      header: 1,
      raw: false,
      defval: "",
      blankrows: false,
    });
    if (!grid.length) continue;
    const parsed = mapSmartTable(grid);
    if (parsed === null) return null;
    rows.push(...parsed);
    if (rows.length > 5000) throw new Error("Import no more than 5,000 products at a time.");
  }
  return rows;
}
