import {
  chunkDocument,
  DOCUMENT_LIMITS,
  type DocumentSource,
  type ExtractedDocument,
} from "./covlo-documents";

export const DOCUMENT_ACCEPT =
  ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xlsx,.xls,.xlsm,.xlsb,.xltx,.xltm,.ods,.csv,.tsv,.txt";
export const bytesBase64 = (bytes: Uint8Array) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192)
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
};
/** Check ZIP expansion metadata before handing Office archives to a parser. */
export function validateOfficeArchive(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return;
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--)
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) throw new Error("The Office archive is incomplete or unsupported.");
  const entries = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true),
    expanded = 0;
  if (entries > 10000 || entries === 65535)
    throw new Error("The Office archive has too many entries.");
  for (let n = 0; n < entries; n++) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50)
      throw new Error("Invalid Office archive directory.");
    if (view.getUint16(offset + 8, true) & 1)
      throw new Error("Unlock the password-protected file before uploading it.");
    expanded += view.getUint32(offset + 24, true);
    if (expanded > 50 * 1024 * 1024)
      throw new Error("The Office file expands beyond the safe 50 MB limit. Split the workbook.");
    offset +=
      46 +
      view.getUint16(offset + 28, true) +
      view.getUint16(offset + 30, true) +
      view.getUint16(offset + 32, true);
  }
}
const lines = (text: string, prefix: string): DocumentSource[] =>
  text
    .replaceAll("\r\n", "\n")
    .split("\n")
    .map((text, i) => ({ ref: `${prefix}:${i + 1}`, text }))
    .filter((r) => r.text.trim());

export async function readCovloDocument(
  file: File,
  options: {
    progress?: (message: string) => void;
    legacyDoc?: (base64: string) => Promise<string>;
  } = {},
): Promise<ExtractedDocument> {
  if (!file.size || file.size > DOCUMENT_LIMITS.bytes)
    throw new Error("Choose a non-empty document up to 12 MB.");
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const fingerprint = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  let sources: DocumentSource[] = [],
    pages = 1;
  options.progress?.("Reading every document section…");
  if (extension === "pdf") {
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-")
      throw new Error("This file is not a valid PDF.");
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = (
      await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
    ).default;
    const task = pdfjs.getDocument({ data: bytes, maxImageSize: 4000000, enableXfa: false });
    const pdf = await task.promise;
    try {
      pages = pdf.numPages;
      if (pages > DOCUMENT_LIMITS.pages)
        throw new Error(
          "Review up to 50 PDF pages at once. Split this PDF; no pages were imported.",
        );
      for (let n = 1; n <= pages; n++) {
        options.progress?.(`Reading PDF page ${n} of ${pages}…`);
        const page = await pdf.getPage(n),
          content = await page.getTextContent();
        const rows = new Map<number, { x: number; text: string }[]>();
        for (const item of content.items)
          if ("str" in item && item.str.trim()) {
            const y = Math.round(item.transform[5] / 2) * 2;
            rows.set(y, [...(rows.get(y) ?? []), { x: item.transform[4], text: item.str }]);
          }
        const text = [...rows]
          .sort((a, b) => b[0] - a[0])
          .map(([, cells]) =>
            cells
              .sort((a, b) => a.x - b.x)
              .map((c) => c.text)
              .join("\t"),
          )
          .join("\n");
        const operators = await page.getOperatorList();
        const hasImage = operators.fnArray.some(
          (op) => op === pdfjs.OPS.paintImageXObject || op === pdfjs.OPS.paintInlineImageXObject,
        );
        // A scanned table can coexist with a perfectly readable digital header.
        if (text.trim().length < 100 || hasImage) {
          const initial = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({
            scale: Math.min(1.7, 1400 / initial.width, 1900 / initial.height),
          });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Could not prepare this scanned page.");
          await page.render({ canvas, canvasContext: context, viewport }).promise;
          sources.push({
            ref: `page-${n}`,
            text: `Scanned page ${n}. Classify the page first. Preserve inventory or prescription rows in their matching schema. Sales, financial and stock valuation report contents are analysis only and must never become inventory receipt rows.`,
            image: canvas.toDataURL("image/jpeg", 0.85),
          });
          canvas.width = canvas.height = 0;
        } else sources.push(...lines(text, `page-${n}`));
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  } else if (["png", "jpg", "jpeg", "webp"].includes(extension)) {
    const valid =
      extension === "png"
        ? bytes[0] === 137 && bytes[1] === 80
        : extension === "webp"
          ? new TextDecoder().decode(bytes.subarray(8, 12)) === "WEBP"
          : bytes[0] === 255 && bytes[1] === 216;
    if (!valid) throw new Error("The image contents do not match the selected format.");
    const bitmap = await createImageBitmap(file);
    try {
      if (bitmap.width * bitmap.height > 20000000)
        throw new Error("Use an image smaller than 20 megapixels.");
      const ratio = Math.min(1, 1800 / bitmap.width, 2200 / bitmap.height),
        canvas = document.createElement("canvas");
      canvas.width = Math.ceil(bitmap.width * ratio);
      canvas.height = Math.ceil(bitmap.height * ratio);
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      sources = [
        {
          ref: "image-1",
          text: "Read the complete image, including every table row and any uncertainty.",
          image: canvas.toDataURL("image/jpeg", 0.85),
        },
      ];
      canvas.width = canvas.height = 0;
    } finally {
      bitmap.close();
    }
  } else if (extension === "docx") {
    validateOfficeArchive(bytes);
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ arrayBuffer: bytes.buffer as ArrayBuffer });
    sources = lines(result.value, "document");
  } else if (extension === "doc") {
    if (bytes[0] !== 0xd0 || bytes[1] !== 0xcf)
      throw new Error("This is not a supported Word DOC document. Save it as DOCX or PDF.");
    if (!options.legacyDoc)
      throw new Error("Legacy DOC reading is unavailable. Save this document as DOCX or PDF.");
    sources = lines(await options.legacyDoc(bytesBase64(bytes)), "document");
  } else if (
    ["xlsx", "xls", "xlsm", "xlsb", "xltx", "xltm", "ods", "csv", "tsv"].includes(extension)
  ) {
    validateOfficeArchive(bytes);
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(bytes, {
      type: "array",
      cellDates: true,
      bookVBA: false,
      cellHTML: false,
      cellFormula: true,
    });
    pages = workbook.SheetNames.length;
    if (pages > 50) throw new Error("Review up to 50 worksheets at a time. Split this workbook.");
    for (const [index, name] of workbook.SheetNames.entries()) {
      options.progress?.(`Reading worksheet ${index + 1} of ${pages}: ${name}`);
      const sheet = workbook.Sheets[name];
      if (!sheet?.["!ref"]) continue;
      const range = XLSX.utils.decode_range(sheet["!ref"]);
      if (range.e.r - range.s.r > 20000 || range.e.c - range.s.c > 100)
        throw new Error(
          `Worksheet ${name} exceeds the row/column limit. No rows were dropped; split the workbook.`,
        );
      for (let row = range.s.r; row <= range.e.r; row++) {
        const cells: unknown[] = [];
        for (let col = range.s.c; col <= range.e.c; col++) {
          const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })];
          const value =
            cell?.v ??
            (cell?.f ? "[formula result unavailable; verify in original workbook]" : null);
          cells.push(
            value instanceof Date
              ? value.toISOString().slice(0, 10)
              : value !== null && value !== undefined && cell?.w && cell.w !== String(value)
                ? { value, display: cell.w }
                : (value ?? null),
          );
        }
        if (cells.some((v) => v !== null && String(v).trim()))
          sources.push({
            ref: `sheet-${index + 1}:row-${row + 1}`,
            text: `${name} | ${JSON.stringify(cells)}`,
          });
      }
    }
  } else if (extension === "txt")
    sources = lines(new TextDecoder("utf-8", { fatal: true }).decode(bytes), "text");
  else throw new Error("Choose PDF, image, Word, Excel, ODS, CSV, TSV or TXT.");
  const context = `File: ${file.name.slice(0, 120)}. Earlier source rows are reference for column interpretation, NOT already extracted records. Every row in the current sources must still be extracted exactly once, even when repeated in this reference.\n${sources
    .slice(0, 10)
    .map((s) => s.text)
    .join("\n")
    .slice(0, 2500)}`;
  return {
    name: file.name.slice(0, 120),
    fingerprint,
    chunks: chunkDocument(sources, context).map((chunk, index) =>
      index === 0
        ? {
            ...chunk,
            context: `File: ${file.name.slice(0, 120)}. Extract every supplied data source row exactly once.`,
          }
        : chunk,
    ),
    sourceCount: sources.length,
    pages,
    format: extension,
  };
}
