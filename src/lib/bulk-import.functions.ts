import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCloudHikeAuth } from "./cloudhike-auth-middleware";
import { BULK_KEYS, BULK_LIMITS } from "./bulk-import";
const uuid = z.string().uuid();
const scope = z.object({ pharmacyId: uuid, branchId: uuid });
const job = z.object({ id: uuid });
const target = z.enum(BULK_KEYS);
const edit = z.object({
  id: uuid.optional(),
  revision: z.number().int().positive().optional(),
  values: z.partialRecord(target, z.string().max(4000)),
  mode: z.enum(["new", "update_stock", "skip"]).optional(),
  bulk: z.boolean().optional(),
});
const action = z.discriminatedUnion("action", [
  scope.extend({ action: z.literal("google"), url: z.string().url().max(2000) }),
  scope.extend({ action: z.literal("read-sheets"), url: z.string().url().max(2000) }),
  scope.extend({ action: z.literal("connect") }),
  scope.extend({ action: z.literal("history") }),
  scope.extend({
    action: z.literal("start"),
    kind: z.enum(["upload", "blank", "paste"]),
    name: z.string().trim().min(1).max(240),
    size: z.number().int().min(1).max(BULK_LIMITS.bytes).optional(),
    text: z.string().max(1500000).optional(),
  }),
  job.extend({
    action: z.literal("part"),
    index: z.number().int().min(0).max(19),
    bytes: z.string().max(1398104),
  }),
  job.extend({ action: z.literal("finish") }),
  job.extend({ action: z.literal("enrich") }),
  job.extend({ action: z.literal("review"), offset: z.number().int().min(0).max(5000).optional() }),
  job.extend({ action: z.literal("edit"), edits: z.array(edit).min(1).max(300) }),
  job.extend({ action: z.literal("sheet"), sheet: z.string().max(100) }),
  job.extend({
    action: z.literal("map"),
    mapping: z
      .array(
        z.object({
          source: z.number().int().nonnegative(),
          target: target.nullable(),
          confidence: z.number().min(0).max(1),
        }),
      )
      .max(100),
  }),
  job.extend({ action: z.literal("commit") }),
  job.extend({ action: z.literal("undo") }),
  job.extend({
    action: z.literal("receive"),
    receipt: uuid,
    batch: z.string().trim().min(1).max(160),
    expiry: z.string().max(10),
  }),
]);
export type ImportCommand = z.infer<typeof action>;
export const bulkImportCommand = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((v: unknown) => action.parse(v))
  .handler(async ({ data }): Promise<string> => {
    const { bulkContext, bulkReview, bulkTx, ownBulkJob } =
      await import("./bulk-import-context.server");
    const ctx = await bulkContext();
    const review = await import("./bulk-import-review.server");
    switch (data.action) {
      case "connect":
        return JSON.stringify(
          await (
            await import("./bulk-import-google.server")
          ).connectSheet(ctx, data.pharmacyId, data.branchId),
        );
      case "read-sheets":
        return JSON.stringify(await (await import("./bulk-import-google.server")).readGoogleSheet(ctx,data.pharmacyId,data.branchId,data.url));
      case "google": {
        const sheets = await (
          await import("./bulk-import-google.server")
        ).readGoogleSheet(ctx, data.pharmacyId, data.branchId, data.url);
        if (!sheets.length) throw new Error("Google Sheet is empty");
        const { createHash } = await import("node:crypto");
        return JSON.stringify(
          await review.createBulkJob(ctx, {
            ...data,
            kind: "google",
            name: "Google Sheet",
            sheets,
            fingerprint: createHash("sha256").update(JSON.stringify(sheets)).digest("hex"),
          }),
        );
      }
      case "start":
        return JSON.stringify(await review.createBulkJob(ctx, data));
      case "history":
        return JSON.stringify(await review.bulkHistory(ctx, data.pharmacyId, data.branchId));
      case "review": {
        const result = await bulkReview(ctx, data.id, data.offset);
        const receipts = data.offset
          ? []
          : await bulkTx(
              ctx,
              async (tx) => {
                await ownBulkJob(tx, data.id);
                return await tx`select r.id,r.quantity,r.batch_number,r.expiry_date,s.values_json->>'name' name from public.bulk_import_receipts r join public.bulk_import_rows s on s.id=r.row_id where r.job_id=${data.id}::uuid and r.status='pending' order by s.row_index`;
              },
              true,
            );
        return JSON.stringify({ ...result, receipts });
      }
      case "edit":
        await review.editBulkRows(ctx, data.id, data.edits);
        break;
      case "map":
        await review.remapBulkSheet(ctx, data.id, data.mapping);
        break;
      case "sheet":
        await review.selectBulkSheet(ctx, data.id, data.sheet);
        break;
      case "part":
        await (
          await import("./bulk-import-storage.server")
        ).writeBulkPart(ctx, data.id, data.index, data.bytes);
        break;
      case "finish":
        await (await import("./bulk-import-storage.server")).finishBulkUpload(ctx, data.id);
        if (await (await import("./bulk-import-jobs.server")).queueBulk(ctx, data.id))
          return JSON.stringify("queued");
        if (await (await import("./bulk-import-process.server")).processBulkDocument(ctx, data.id))
          return JSON.stringify("continue");
        break;
      case "enrich":
        return JSON.stringify(
          await (await import("./bulk-import-process.server")).processBulkEnrichment(ctx, data.id),
        );
      case "commit":
        return JSON.stringify(
          await (await import("./bulk-import-commit.server")).commitBulkImport(ctx, data.id),
        );
      case "undo":
        await (await import("./bulk-import-commit.server")).undoBulkImport(ctx, data.id);
        break;
      case "receive":
        await (
          await import("./bulk-import-commit.server")
        ).receiveBulkPending(ctx, data.id, data.receipt, data.batch, data.expiry);
        break;
    }
    return "true";
  });
