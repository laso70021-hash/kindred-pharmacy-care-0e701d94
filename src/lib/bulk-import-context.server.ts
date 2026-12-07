import type postgres from "postgres";
import { nativeRequestIdentity } from "./cloudhike-server-client.server";
import type { primaryRuntime } from "./primary-runtime.server";
import type { PrimaryActor } from "./primary-session.server";
import type { BulkJob, BulkRow, BulkSheet } from "./bulk-import";
export type BulkContext = { runtime: ReturnType<typeof primaryRuntime>; actor: PrimaryActor };
export type BulkTx = postgres.TransactionSql;
export interface InternalBulkJob extends BulkJob {
  file_size: number;
  fingerprint: string | null;
  source_kind: "upload" | "paste" | "google" | "blank";
  source_json: Record<string, unknown>;
  parsed_json: BulkSheet[];
  worker_cursor: number;
  lease_token: string | null;
  lease_until: string | null;
  covlo_thread_id: string | null;
}
export async function bulkContext(): Promise<BulkContext> {
  const context = await nativeRequestIdentity();
  if (!(await context.runtime.isActive())) throw new Error("CloudHike is not ready for imports");
  return context;
}
export async function bulkTx<T>(
  context: BulkContext,
  work: (tx: BulkTx) => Promise<T>,
  readOnly = false,
): Promise<T> {
  return context.runtime.db.begin(readOnly ? "read only" : "read write", async (tx) => {
    await tx`select set_config('request.jwt.claim.sub',${context.actor.id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
    return work(tx);
  }) as Promise<T>;
}
export async function authorizeBulk(tx: BulkTx, pharmacy: string, branch: string, write = true) {
  const [permission] =
    await tx`select public.can_bulk_import(${pharmacy}::uuid,${branch}::uuid,${write}) allowed`;
  if (!permission?.["allowed"])
    throw new Error(
      "Import access requires an assigned active branch, product import/view and price permissions.",
    );
}
export async function ownBulkJob(
  tx: BulkTx,
  id: string,
  write = false,
  lock = false,
): Promise<InternalBulkJob> {
  const [access] = await tx`select public.can_access_bulk_import(${id}::uuid,${write}) allowed`;
  if (!access?.["allowed"]) throw new Error("This import is outside your workspace access.");
  const rows = lock
    ? await tx`select * from public.bulk_import_jobs where id=${id}::uuid for update`
    : await tx`select * from public.bulk_import_jobs where id=${id}::uuid`;
  const job = rows[0] as unknown as InternalBulkJob | undefined;
  if (!job) throw new Error("This import is unavailable or outside your workspace access.");
  await authorizeBulk(tx, job.pharmacy_id, job.branch_id, write);
  return job;
}
export function publicBulkJob(job: InternalBulkJob): BulkJob {
  const {
    id,
    pharmacy_id,
    branch_id,
    created_by,
    file_name,
    file_type,
    status,
    step,
    progress,
    revision,
    selected_sheet,
    sheet_names,
    summary_json,
    warnings_json,
    error_message,
    created_at,
    committed_at,
    undone_at,
    scan_status,
  } = job;
  return {
    id,
    pharmacy_id,
    branch_id,
    created_by,
    file_name,
    file_type,
    status,
    step,
    progress,
    revision,
    selected_sheet,
    sheet_names,
    summary_json,
    warnings_json,
    error_message,
    created_at,
    committed_at,
    undone_at,
    scan_status,
  };
}
export async function bulkEvent(
  tx: BulkTx,
  job: string,
  actor: string,
  action: string,
  details: Record<string, unknown> = {},
) {
  await tx`insert into public.bulk_import_events(job_id,actor_id,action,details) values(${job}::uuid,${actor}::uuid,${action},${JSON.stringify(details)}::text::jsonb)`;
}
export async function bulkReview(context: BulkContext, id: string, offset = 0) {
  return bulkTx(
    context,
    async (tx) => {
      const job = await ownBulkJob(tx, id);
      const candidates =
        (await tx`select * from public.bulk_import_rows where job_id=${id}::uuid and sheet_name=${job.selected_sheet} order by row_index limit 200 offset ${offset}`) as unknown as BulkRow[];
      const rows: BulkRow[] = [];
      let bytes = 0;
      for (const row of candidates) {
        const size = Buffer.byteLength(JSON.stringify(row));
        if (rows.length && bytes + size > 800000) break;
        rows.push(row);
        bytes += size;
      }
      const [count] =
        await tx`select count(*)::int total from public.bulk_import_rows where job_id=${id}::uuid and sheet_name=${job.selected_sheet}`;
      const sheet = job.parsed_json.find((s) => s.name === job.selected_sheet);
      const categories =
        await tx`select name from public.categories where pharmacy_id=${job.pharmacy_id}::uuid and is_active order by name`;
      const [branch] =
        await tx`select code,name from public.branches where id=${job.branch_id}::uuid and pharmacy_id=${job.pharmacy_id}::uuid`;
      return {
        job: publicBulkJob(job),
        rows,
        total: Number(count?.["total"] ?? 0),
        nextOffset: offset + rows.length,
        mapping: sheet?.mapping ?? [],
        headers: sheet?.headers ?? [],
        sample: sheet?.rows[0] ?? [],
        categories: categories.map((c) => String(c["name"])),
        branchCode: String(branch?.["code"] ?? ""),
        branchName: String(branch?.["name"] ?? ""),
      };
    },
    true,
  );
}
