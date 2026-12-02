import { z } from "zod";

export const smartDocUrl = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((value) => {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === "443") &&
      host.includes(".") &&
      !host.endsWith(".local") &&
      !host.endsWith(".internal") &&
      !host.endsWith(".localhost") &&
      !host.startsWith("[") &&
      !/^\d+(\.\d+){3}$/.test(host)
    );
  }, "Use a public HTTPS website URL without login credentials.");

export const smartDocRequest = z
  .object({
    pharmacyId: z.string().uuid(),
    branchId: z.string().uuid(),
    scraperId: z.number().int().positive(),
    urls: z.array(smartDocUrl).min(1).max(10),
    next: z.string().max(10000).optional(),
  })
  .strict();

export type SmartDocRow = Record<string, string>;
export type SmartDocResult = { rows: SmartDocRow[]; next: string | null; failedPages: number };

/** Preserve extracted values as text; this is a source preview, not an inventory mapping. */
export function smartDocResult(payload: unknown, allowedUrls: string[]): SmartDocResult {
  const parsed = z
    .object({
      response: z.array(
        z.object({
          url: z.string(),
          results: z.array(z.record(z.string(), z.unknown())).optional(),
          error: z.unknown().optional(),
        }),
      ),
      meta: z.object({ next: z.string().nullable().optional() }).optional(),
    })
    .parse(payload);
  const rows: SmartDocRow[] = [];
  let failedPages = 0;
  for (const page of parsed.response) {
    if (!allowedUrls.includes(page.url))
      throw new Error("Smart Doc returned an unexpected source URL.");
    if (page.error || !page.results?.length) {
      failedPages++;
      continue;
    }
    for (const row of page.results) {
      if ("error" in row) {
        failedPages++;
        continue;
      }
      if (rows.length >= 2000)
        throw new Error("Too many extracted rows. Extract fewer pages at a time.");
      const entries = Object.entries(row);
      if (entries.length > 100)
        throw new Error("Too many extracted columns. Use a smaller scraper template.");
      rows.push(
        Object.fromEntries([
          ["Source URL", page.url],
          ...entries
            .filter(([key]) => key !== "Source URL")
            .map(([key, value]) => [
              key,
              value == null ? "" : typeof value === "string" ? value : JSON.stringify(value),
            ]),
        ]),
      );
    }
  }
  return { rows, next: parsed.meta?.next ?? null, failedPages };
}

export function smartDocCsv(rows: SmartDocRow[]): string {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const cell = (value: string) =>
    `"${(/^[\s]*[=+@-]/.test(value) ? "'" + value : value).replaceAll('"', '""')}"`;
  return [columns, ...rows.map((row) => columns.map((key) => row[key] ?? ""))]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
