import { createHmac, timingSafeEqual } from "node:crypto";
import { primaryRuntime } from "./primary-runtime.server";
import { withImportWorker } from "./cloudhike-worker.server";
import { bulkTx, ownBulkJob, type BulkContext } from "./bulk-import-context.server";
import { processBulkDocument, processBulkEnrichment } from "./bulk-import-process.server";
export function verifyImportDelivery(body: string, header: string, key: string, now = Date.now()) {
  const match = /^t=(\d+),\s*v1=([a-f0-9]{64})$/i.exec(header);
  if (!key || !match || Math.abs(now / 1000 - Number(match[1])) > 300) return false;
  const signature = createHmac("sha256", key)
    .update(match[1] + "." + body)
    .digest();
  return timingSafeEqual(signature, Buffer.from(match[2]!, "hex"));
}
export async function queueBulk(ctx: BulkContext, id: string) {
  await bulkTx(ctx, (tx) => ownBulkJob(tx, id, true), true);
  const key = process.env["JOBS_API_KEY"],
    base = process.env["JOBS_API_URL"],
    origin = process.env["CLOUDHIKE_AUTH_ORIGIN"];
  if (!key || !base || !origin || new URL(origin).protocol !== "https:") return false;
  const res = await fetch(base.replace(/\/$/, "") + "/runs", {
    method: "POST",
    headers: { "x-api-key": key, "content-type": "application/json" },
    redirect: "error",
    body: JSON.stringify({
      url: new URL("/api/imports/worker", origin).href,
      method: "POST",
      body: { jobId: id },
      timeoutSeconds: 300,
      retries: 0,
      storeResponse: false,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok)
    throw new Error("CloudHike could not schedule this import. Open the saved job to retry.");
  return true;
}
export async function importDelivery(request: Request) {
  const raw = await request.text();
  if (
    !verifyImportDelivery(
      raw,
      request.headers.get("x-cloudhike-signature") ?? "",
      process.env["JOBS_API_KEY"] ?? "",
    )
  )
    return new Response("Unauthorized", { status: 401 });
  const body = JSON.parse(raw);
  if (!/^[a-f0-9-]{36}$/.test(body.jobId)) return new Response("Invalid job", { status: 400 });
  const runtime = primaryRuntime(request);
  if (!(await runtime.isActive())) return new Response("Unavailable", { status: 503 });
  // Resolve the actor only from the persisted job after authenticating CloudHike.
  const actorId = await runtime.db.begin(async (tx) => {
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const [j] =
      await tx`select created_by from public.bulk_import_jobs where id=${body.jobId}::uuid`;
    return j?.["created_by"];
  });
  if (!actorId) return new Response("Unknown job", { status: 404 });
  const actor = { id: String(actorId), email: "", version: "worker", method: "password" as const };
  return withImportWorker(runtime, actor, async () => {
    const ctx = { runtime, actor };
    const job = await bulkTx(ctx, (tx) => ownBulkJob(tx, body.jobId, true), true);
    if (job.status === "queued" && (await processBulkDocument(ctx, job.id))) {
      await queueBulk(ctx, job.id);
      return Response.json({ ok: true });
    }
    if (await processBulkEnrichment(ctx, job.id)) await queueBulk(ctx, job.id);
    return Response.json({ ok: true });
  });
}
