import Papa from "papaparse";
import { BULK_LIMITS, mapBulkColumns, privateColumn, type BulkSheet } from "./bulk-import";
export interface BulkDocumentSource {
  ref: string;
  text: string;
  imagePath?: string;
}
export interface ParsedBulkDocument {
  format: string;
  sheets: BulkSheet[];
  sources: BulkDocumentSource[];
  warnings: string[];
}
export function inspectOfficeArchive(bytes: Uint8Array) {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--)
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) throw new Error("The Office archive is incomplete.");
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true),
    expanded = 0;
  if (count > 10000 || count === 65535) throw new Error("The Office archive is too large.");
  for (let n = 0; n < count; n++) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50)
      throw new Error("Invalid Office archive directory.");
    if (view.getUint16(offset + 8, true) & 1)
      throw new Error("Remove the file password before importing.");
    expanded += view.getUint32(offset + 24, true);
    if (expanded > 50 * 1024 * 1024)
      throw new Error("The Office file expands beyond the safe 50 MB limit.");
    offset +=
      46 +
      view.getUint16(offset + 28, true) +
      view.getUint16(offset + 30, true) +
      view.getUint16(offset + 32, true);
  }
}
export function parseBulkText(text: string, name = "Sheet 1"): BulkSheet {
  if (text.length > 2_000_000) throw new Error("Split this text into smaller lists.");
  if (text.includes("\u0000")) throw new Error("This text file contains binary data.");
  const lines = text
    .replace(/^\uFEFF/, "")
    .replaceAll("\r\n", "\n")
    .trim();
  let grid: string[][];
  if (!/[\t,;|]/.test(lines.split("\n")[0] ?? "") && / {2,}/.test(lines))
    grid = lines
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => line.trim().split(/ {2,}/));
  else {
    const result = Papa.parse<string[]>(lines, {
      skipEmptyLines: "greedy",
      delimitersToGuess: ["\t", ",", ";", "|"],
    });
    if (result.errors.some((error) => error.code !== "UndetectableDelimiter"))
      throw new Error("The text table has invalid quoting.");
    grid = result.data;
  }
  return bulkSheetFromGrid(name, grid);
}
export function bulkSheetFromGrid(name: string, grid: unknown[][]): BulkSheet {
  const nonempty = grid.filter((row) => row.some((cell) => String(cell ?? "").trim()));
  if (nonempty.length > BULK_LIMITS.rows + 1)
    throw new Error("Import at most 5,000 rows. Split this worksheet.");
  if (nonempty.some((row) => row.length > BULK_LIMITS.columns))
    throw new Error("Import at most 100 source columns.");
  const strings = nonempty.map((row) => row.map((cell) => String(cell ?? "").trim()));
  const first = strings[0] ?? [];
  const known = mapBulkColumns(first).filter((column) => column.target).length;
  const hasHeader = known > 0 || first.some(privateColumn);
  const headers = hasHeader ? first : first.map((_, index) => `Column ${index + 1}`);
  const rawRows = hasHeader ? strings.slice(1) : strings;
  if (
    rawRows.length > BULK_LIMITS.rows ||
    rawRows.some((row) => row.some((cell) => cell.length > 4000))
  )
    throw new Error("Split long cells or worksheets before import.");
  const keep = headers
    .map((header, index) => ({ header, index }))
    .filter((column) => !privateColumn(column.header));
  const warnings =
    keep.length !== headers.length
      ? ["Patient/contact columns were excluded before Covlo processing."]
      : [];
  const safeHeaders = keep.map((column) => column.header);
  return {
    name: name.slice(0, 100),
    headers: safeHeaders,
    rows: rawRows.map((row) => keep.map((column) => row[column.index] ?? "")),
    mapping: mapBulkColumns(safeHeaders),
    warnings,
  };
}
export async function scanBulkFile(bytes: Uint8Array) {
  const endpoint = process.env["BULK_IMPORT_SCAN_URL"],
    token = process.env["BULK_IMPORT_SCAN_TOKEN"];
  if (!endpoint || !token)
    throw new Error(
      "The import scanner is not configured. Ask the platform administrator to add its private settings.",
    );
  const url = new URL(endpoint);
  if (url.protocol !== "https:" && process.env["CLOUDHIKE_AUTH_DEVELOPMENT"] !== "1")
    throw new Error("The import scanner must use HTTPS.");
  const response = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/octet-stream" },
    body: Buffer.from(bytes),
    redirect: "error",
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok)
    throw new Error(`The import scanner is unavailable (${response.status}). No file was parsed.`);
  const result = await response.json();
  if (result?.clean !== true)
    throw new Error("This file did not pass the security scan. Nothing was imported.");
  return "clean";
}
export async function parseBulkFile(
  bytes: Uint8Array,
  fileName: string,
  storeImage: (bytes: Uint8Array, ref: string) => Promise<string>,
): Promise<ParsedBulkDocument> {
  if (!bytes.length || bytes.length > BULK_LIMITS.bytes)
    throw new Error("Choose a non-empty file up to 20 MB.");
  inspectOfficeArchive(bytes);
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  const { fileTypeFromBuffer } = await import("file-type");
  const detected = await fileTypeFromBuffer(bytes).catch(() => undefined);
  const warnings: string[] = [],
    sheets: BulkSheet[] = [],
    sources: BulkDocumentSource[] = [];
  if (["xlsx", "xlsm", "xls", "ods"].includes(extension)) {
    if (!["xlsx", "xlsm", "xls", "ods", "cfb", "zip"].includes(detected?.ext ?? ""))
      throw new Error("The file contents do not match an Excel/ODS workbook.");
    const XLSX = await import("xlsx");
    const book = XLSX.read(bytes, {
      type: "array",
      cellDates: true,
      bookVBA: false,
      cellHTML: false,
      cellFormula: true,
    });
    if (book.SheetNames.length > 50) throw new Error("Import at most 50 worksheets per workbook.");
    let total = 0;
    for (const name of book.SheetNames) {
      const sheet = book.Sheets[name];
      if (!sheet?.["!ref"]) continue;
      const range = XLSX.utils.decode_range(sheet["!ref"]);
      if (range.e.r - range.s.r > BULK_LIMITS.rows || range.e.c - range.s.c >= BULK_LIMITS.columns)
        throw new Error(`Worksheet ${name} exceeds the 5,000-row/100-column limit.`);
      const grid: unknown[][] = [];
      for (let r = range.s.r; r <= range.e.r; r++) {
        const cells: unknown[] = [];
        for (let c = range.s.c; c <= range.e.c; c++) {
          const cell = sheet[XLSX.utils.encode_cell({ r, c })];
          if (cell?.f && cell.v == null)
            warnings.push(`Worksheet ${name}, row ${r + 1}: a formula has no saved result.`);
          const value = cell?.v;
          cells.push(value instanceof Date ? value.toISOString().slice(0, 10) : (value ?? ""));
        }
        grid.push(cells);
      }
      const parsed = bulkSheetFromGrid(name, grid);
      total += parsed.rows.length;
      if (total > BULK_LIMITS.rows)
        throw new Error(
          "Import at most 5,000 rows across the selected workbook. Split this workbook.",
        );
      sheets.push(parsed);
    }
    if (extension === "xlsm")
      warnings.push("Workbook macros were ignored. Only saved cell values are read.");
  } else if (["csv", "tsv", "txt"].includes(extension)) {
    if (detected && !["txt", "csv", "tsv"].includes(detected.ext))
      throw new Error("This is not a text table.");
    const encoding =
      bytes[0] === 0xff && bytes[1] === 0xfe
        ? "utf-16le"
        : bytes[0] === 0xfe && bytes[1] === 0xff
          ? "utf-16be"
          : "utf-8";
    sheets.push(parseBulkText(new TextDecoder(encoding, { fatal: true }).decode(bytes)));
  } else if (extension === "docx") {
    if (!["docx", "zip"].includes(detected?.ext ?? ""))
      throw new Error("The file contents do not match a Word document.");
    const mammoth = await import("mammoth");
    const { parse } = await import("node-html-parser");
    const html = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) });
    const document = parse(html.value);
    for (const [index, table] of document.querySelectorAll("table").entries()) {
      const grid = table
        .querySelectorAll("tr")
        .map((row) => row.querySelectorAll("td,th").map((cell) => cell.text));
      if (grid.length) sheets.push(bulkSheetFromGrid(`Table ${index + 1}`, grid));
      table.remove();
    }
    const text = document.text.trim();
    if (text) sources.push({ ref: "document-text", text });
  } else if (extension === "doc") {
    if (!["cfb", "doc"].includes(detected?.ext ?? ""))
      throw new Error("The file contents do not match a Word DOC document.");
    const { default: WordExtractor } = await import("word-extractor");
    const document = await new WordExtractor().extract(Buffer.from(bytes));
    sources.push({ ref: "document-text", text: document.getBody() });
  } else if (extension === "rtf") {
    const text = new TextDecoder("utf-8").decode(bytes);
    if (!text.trimStart().startsWith("{\\rtf"))
      throw new Error("The file contents do not match an RTF document.");
    const { default: parse } = await import("rtf-parser");
    const document = await new Promise<{ content: { content: { value: string }[] }[] }>(
      (resolve, reject) =>
        parse.string(
          text.replace(/\\cell\b/g, "\t").replace(/\\row\b/g, "\\par "),
          (error: Error | null, result: { content: { content: { value: string }[] }[] }) =>
            error ? reject(error) : resolve(result),
        ),
    );
    sources.push({
      ref: "document-text",
      text: document.content
        .map((paragraph) => paragraph.content.map((span) => span.value ?? "").join(""))
        .join("\n"),
    });
  } else if (["jpg", "jpeg", "png", "webp", "heic", "heif"].includes(extension)) {
    if (!["jpg", "png", "webp", "heic", "heif"].includes(detected?.ext ?? ""))
      throw new Error("The file contents do not match a supported photo.");
    let image = bytes;
    if (["heic", "heif"].includes(detected?.ext ?? "")) {
      const { default: convert } = await import("heic-convert");
      image = new Uint8Array(
        await convert({ buffer: Buffer.from(bytes), format: "JPEG", quality: 0.85 }),
      );
    }
    const { default: sharp } = await import("sharp");
    const photo = sharp(image, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true });
    const jpeg = await photo.jpeg({ quality: 85 }).toBuffer();
    sources.push({
      ref: "image-1",
      text: "Read every stock-list row. Leave unclear values blank.",
      imagePath: await storeImage(jpeg, "image-1"),
    });
  } else if (extension === "pdf") {
    if (detected?.ext !== "pdf") throw new Error("The file contents do not match a PDF.");
    const [canvas, pdfjs, worker] = await Promise.all([
      import("@napi-rs/canvas"),
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("pdfjs-dist/legacy/build/pdf.worker.mjs"),
    ]);
    const host = globalThis as typeof globalThis & { pdfjsWorker?: unknown };
    host.pdfjsWorker = worker;
    const task = pdfjs.getDocument({
      data: new Uint8Array(bytes),
      enableXfa: false,
      maxImageSize: 20_000_000,
      useSystemFonts: true,
    });
    const pdf = await task.promise;
    try {
      if (pdf.numPages > BULK_LIMITS.pages)
        throw new Error("Import at most 20 PDF pages. Split this PDF.");
      for (let pageIndex = 1; pageIndex <= pdf.numPages; pageIndex++) {
        const page = await pdf.getPage(pageIndex);
        const text = await page.getTextContent();
        const lines = new Map<number, { x: number; text: string }[]>();
        for (const item of text.items) {
          if (!("str" in item)) continue;
          const y = Math.round(item.transform[5] / 3) * 3;
          const line = lines.get(y) ?? [];
          line.push({ x: item.transform[4], text: item.str });
          lines.set(y, line);
        }
        const content = [...lines]
          .sort((a, b) => b[0] - a[0])
          .map(([, line]) =>
            line
              .sort((a, b) => a.x - b.x)
              .map((cell) => cell.text)
              .join("\t"),
          )
          .join("\n");
        const operators = await page.getOperatorList();
        const hasImage = operators.fnArray.some(
          (op) => op === pdfjs.OPS.paintImageXObject || op === pdfjs.OPS.paintInlineImageXObject,
        );
        if (
          content.trim().length < 100 ||
          (hasImage && content.split("\n").filter((line) => /\d/.test(line)).length < 3)
        ) {
          const initial = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({
            scale: Math.min(2, 2000 / initial.width, 2600 / initial.height),
          });
          const target = canvas.createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
          await page.render({
            canvas: target as unknown as HTMLCanvasElement,
            canvasContext: target.getContext("2d") as unknown as CanvasRenderingContext2D,
            viewport,
          }).promise;
          for (let top = 0, index = 1; top < target.height; top += 620, index++) {
            const height = Math.min(660, target.height - top);
            const tile = canvas.createCanvas(target.width, height);
            tile
              .getContext("2d")
              .drawImage(target, 0, top, target.width, height, 0, 0, target.width, height);
            const ref = `pdf-${pageIndex}-section-${index}`;
            sources.push({
              ref,
              text: `PDF page ${pageIndex}, vertical section ${index}. Read complete visible rows only.`,
              imagePath: await storeImage(tile.toBuffer("image/jpeg", 85), ref),
            });
            tile.width = tile.height = 1;
          }
          target.width = target.height = 1;
        } else sources.push({ ref: `pdf-${pageIndex}`, text: content });
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  } else throw new Error("Choose Excel, ODS, CSV, TSV, PDF, image, Word or RTF.");
  if (sheets.reduce((n, sheet) => n + sheet.rows.length, 0) > BULK_LIMITS.rows)
    throw new Error("Import at most 5,000 rows per document.");
  if (
    sources.some((source) =>
      /patient\s*(?:name|id|phone|record)|date\s*of\s*birth|prescription\s*(?:number|no\b)/i.test(
        source.text,
      ),
    )
  )
    throw new Error("This document appears to contain patient records. Import a stock-only list.");
  for (const source of sources)
    if (source.text.length > 2_000_000)
      throw new Error("Split this document into smaller stock lists.");
  if (!sheets.length && !sources.some((source) => source.text.trim() || source.imagePath))
    throw new Error("No readable stock data was found.");
  return {
    format: extension,
    sheets,
    sources,
    warnings: [...new Set([...warnings, ...sheets.flatMap((sheet) => sheet.warnings)])],
  };
}
