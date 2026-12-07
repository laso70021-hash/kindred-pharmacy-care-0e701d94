import { createHash } from "node:crypto";
import { BULK_LIMITS } from "./bulk-import";
import { nativeStorage } from "./cloudhike-storage.server";
import { bulkTx, ownBulkJob, bulkEvent, type BulkContext } from "./bulk-import-context.server";
export async function writeBulkPart(
  context: BulkContext,
  jobId: string,
  index: number,
  base64: string,
) {
  const bytes = Buffer.from(base64, "base64");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const job = await bulkTx(context, (tx) => ownBulkJob(tx, jobId, true), true);
  if (job.status !== "uploading" || job.source_kind !== "upload")
    throw new Error("This import is not accepting file parts.");
  const expected = Math.min(BULK_LIMITS.partBytes, job.file_size - index * BULK_LIMITS.partBytes);
  if (
    index < 0 ||
    index >= 20 ||
    !Number.isInteger(index) ||
    bytes.length !== expected ||
    expected <= 0
  )
    throw new Error("Invalid upload part size.");
  const path = `${job.pharmacy_id}/bulk/${job.id}/part-${index}`;
  const [prior] = await context.runtime
    .db`select sha256,size from afyadawa_primary.file_links where bucket='document-imports' and path=${path}`;
  if (prior) {
    if (prior["sha256"] !== hash || Number(prior["size"]) !== bytes.length)
      throw new Error("This upload part already contains different data. Restart the import.");
  } else {
    const saved = await nativeStorage(context.runtime.db, context.actor, true)
      .from("document-imports")
      .upload(path, bytes, { contentType: "application/octet-stream" });
    if (saved.error) throw new Error("The private upload failed. Retry this file part.");
  }
  return bulkTx(context, async (tx) => {
    const current = await ownBulkJob(tx, jobId, true, true);
    if (current.status !== "uploading") throw new Error("The upload changed.");
    await tx`insert into public.bulk_import_upload_parts(job_id,part_index,path,sha256,size) values(${jobId}::uuid,${index},${path},${hash},${bytes.length}) on conflict(job_id,part_index) do nothing`;
    const [partCount] =
      await tx`select count(*)::int count from public.bulk_import_upload_parts where job_id=${jobId}::uuid`;
    await tx`update public.bulk_import_jobs set progress=${`Uploaded ${Number(partCount?.["count"] ?? 0)} of ${Math.ceil(job.file_size / BULK_LIMITS.partBytes)} file parts`},updated_at=now() where id=${jobId}::uuid`;
    return { uploaded: Number(partCount?.["count"] ?? 0) };
  });
}
export async function readBulkObject(
  context: BulkContext,
  path: string,
  max: number = BULK_LIMITS.bytes,
): Promise<Uint8Array> {
  const signed = await nativeStorage(context.runtime.db, context.actor, true)
    .from("document-imports")
    .createSignedUrl(path, 60);
  if (signed.error || !signed.data) throw new Error("This private import source is unavailable.");
  const response = await fetch(signed.data.signedUrl, { signal: AbortSignal.timeout(30000) });
  if (!response.ok || Number(response.headers.get("content-length") ?? 0) > max)
    throw new Error("The private import source could not be read safely.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  if (!reader) throw new Error("The private import source is empty.");
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.length;
    if (size > max) {
      await reader.cancel();
      throw new Error("The private import source exceeds its size limit.");
    }
    chunks.push(part.value);
  }
  return new Uint8Array(Buffer.concat(chunks));
}
export async function readBulkUpload(context: BulkContext, jobId: string) {
  const { job, parts } = await bulkTx(
    context,
    async (tx) => ({
      job: await ownBulkJob(tx, jobId, true),
      parts:
        await tx`select * from public.bulk_import_upload_parts where job_id=${jobId}::uuid order by part_index`,
    }),
    true,
  );
  if (parts.length !== Math.ceil(job.file_size / BULK_LIMITS.partBytes))
    throw new Error("The upload is incomplete. Upload all file parts before processing.");
  const buffers: Uint8Array[] = [];
  for (const [index, part] of parts.entries()) {
    if (Number(part["part_index"]) !== index) throw new Error("The upload is incomplete.");
    const bytes = await readBulkObject(context, String(part["path"]), BULK_LIMITS.partBytes);
    if (createHash("sha256").update(bytes).digest("hex") !== part["sha256"])
      throw new Error("The private upload checksum changed. Restart this import.");
    buffers.push(bytes);
  }
  const bytes = new Uint8Array(Buffer.concat(buffers));
  if (bytes.length !== job.file_size)
    throw new Error("The upload size changed. Restart this import.");
  return bytes;
}
export async function storeBulkImage(
  context: BulkContext,
  jobId: string,
  bytes: Uint8Array,
  ref: string,
) {
  const job = await bulkTx(context, (tx) => ownBulkJob(tx, jobId, true), true);
  const path = `${job.pharmacy_id}/bulk/${job.id}/${ref.replace(/[^a-zA-Z0-9_-]/g, "-")}-${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}.jpg`;
  const [existing] = await context.runtime
    .db`select path from afyadawa_primary.file_links where bucket='document-imports' and path=${path}`;
  if (!existing) {
    const result = await nativeStorage(context.runtime.db, context.actor, true)
      .from("document-imports")
      .upload(path, bytes, { contentType: "image/jpeg" });
    if (result.error) throw new Error("The source preview could not be stored privately.");
  }
  return path;
}
export async function finishBulkUpload(context: BulkContext, jobId: string) {
  return bulkTx(context, async (tx) => {
    const job = await ownBulkJob(tx, jobId, true, true);
    if (job.status !== "uploading") return { id: job.id, status: job.status };
    const [partCount] =
      await tx`select count(*)::int count from public.bulk_import_upload_parts where job_id=${jobId}::uuid`;
    if (Number(partCount?.["count"] ?? 0) !== Math.ceil(job.file_size / BULK_LIMITS.partBytes))
      throw new Error("Upload all file parts before processing.");
    await tx`update public.bulk_import_jobs set status='queued',progress='Reading document',revision=revision+1,updated_at=now() where id=${jobId}::uuid`;
    await bulkEvent(tx, jobId, context.actor.id, "upload_completed", {
      parts: Number(partCount?.["count"] ?? 0),
      bytes: job.file_size,
    });
    return { id: jobId, status: "queued" };
  });
}
