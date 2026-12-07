import { createHash, randomUUID } from "node:crypto";
import { bulkTx, ownBulkJob, bulkEvent, type BulkContext } from "./bulk-import-context.server";
import { readBulkUpload, storeBulkImage } from "./bulk-import-storage.server";
import { scanBulkFile, parseBulkFile, bulkSheetFromGrid } from "./bulk-import-parse.server";
import { bulkAI, enrichBulkRows } from "./bulk-import-ai.server";
import { stageBulkSheet } from "./bulk-import-review.server";
import { BULK_KEYS, BULK_LIMITS, BULK_PROTECTED, type BulkMeta } from "./bulk-import";

export async function processBulkDocument(ctx: BulkContext, id: string) {
  const lease = randomUUID();
  const job = await bulkTx(ctx, async (tx) => {
    const job = await ownBulkJob(tx, id, true, true);
    if (job.status !== "queued") return null;
    await tx`update public.bulk_import_jobs set status='processing',step=1,progress='Reading document',lease_token=${lease}::uuid,lease_until=now()+interval '5 minutes' where id=${id}::uuid`;
    return job;
  });
  if (!job) return;
  try {
    const bytes = await readBulkUpload(ctx, id);
    await scanBulkFile(bytes);
    const digest = createHash("sha256").update(bytes).digest("hex");
    const parsed = await parseBulkFile(bytes, job.file_name, (image, ref) =>
      storeBulkImage(ctx, id, image, ref),
    );
    await bulkTx(ctx, async (tx) => {
      await ownBulkJob(tx, id, true);
      await tx`update public.bulk_import_jobs set step=2,scan_status='clean',fingerprint=${digest},progress='Finding product columns' where id=${id}::uuid`;
    });
    const extracted: string[][] = [];
    const evidence: BulkMeta[] = [];
    for (const source of parsed.sources) {
      if (source.text.length > 30000)
        throw new Error("Split long document pages into smaller stock lists.");
      const result = await bulkAI(ctx, id, [source]);
      for (const row of result.rows) {
        const meta: BulkMeta = {};
        for (const cell of row.cells) {
          if (!cell.value) continue;
          meta[cell.field] = {
            source: cell.confidence >= 0.9 ? "ai" : "suggestion",
            original: null,
            confidence: cell.confidence,
            sourceRef: source.ref,
            ...(cell.confidence < 0.9 && !BULK_PROTECTED.includes(cell.field)
              ? { suggestion: cell.value }
              : {}),
          };
        }
        evidence.push(meta);
        extracted.push(
          BULK_KEYS.map((field) => {
            const cell = row.cells.find((c) => c.field === field);
            return cell && cell.confidence >= 0.9 ? (cell.value ?? "") : "";
          }),
        );
        if (extracted.length > BULK_LIMITS.rows)
          throw new Error("The document exceeds 5,000 product rows.");
      }
    }
    if (extracted.length)
      parsed.sheets.push({
        ...bulkSheetFromGrid("Document rows", [Array.from(BULK_KEYS), ...extracted]),
        cellEvidence: evidence,
      });
    if (
      !parsed.sheets.length ||
      parsed.sheets.reduce((sum, s) => sum + s.rows.length, 0) > BULK_LIMITS.rows
    )
      throw new Error("Choose a document with 1 to 5,000 product rows.");
    await bulkTx(ctx, async (tx) => {
      const current = await ownBulkJob(tx, id, true, true);
      if (current.lease_token !== lease) throw new Error("Import session changed.");
      for (const sheet of parsed.sheets) await stageBulkSheet(tx, job, sheet);
      const selected = [...parsed.sheets].sort((a, b) => b.rows.length - a.rows.length)[0]!.name;
      await tx`update public.bulk_import_jobs set status='review',step=4,file_type=${parsed.format},parsed_json=${JSON.stringify(parsed.sheets)}::text::jsonb,sheet_names=${parsed.sheets.map((s) => s.name)},selected_sheet=${selected},warnings_json=${JSON.stringify(parsed.warnings)}::text::jsonb,progress='Ready for review',revision=revision+1,lease_token=null,lease_until=null where id=${id}::uuid`;
      await bulkEvent(tx, id, ctx.actor.id, "ready_for_review");
    });
  } catch (error) {
    await bulkTx(ctx, async (tx) => {
      await ownBulkJob(tx, id, true);
      await tx`update public.bulk_import_jobs set status='failed',error_message=${error instanceof Error ? error.message.slice(0, 400) : "Document processing failed"},lease_token=null,lease_until=null where id=${id}::uuid and lease_token=${lease}::uuid`;
    });
    throw error;
  }
}
export async function processBulkEnrichment(ctx: BulkContext, id: string) {
  const acquired = await bulkTx(ctx, async (tx) => {
    await ownBulkJob(tx, id, true);
    return await tx`update public.bulk_import_jobs set lease_until=now()+interval '4 minutes',step=3,progress='Fixing names and matching categories' where id=${id}::uuid and status in ('review','partial') and (lease_until is null or lease_until<now()) returning id`;
  });
  if (!acquired.length) return false;
  try {
    return await enrichBulkRows(ctx, id);
  } finally {
    await bulkTx(ctx, async (tx) => {
      await ownBulkJob(tx, id, true);
      await tx`update public.bulk_import_jobs set lease_until=null,step=4,progress='Ready for review' where id=${id}::uuid`;
    });
  }
}
