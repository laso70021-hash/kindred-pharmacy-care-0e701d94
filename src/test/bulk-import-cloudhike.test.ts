import postgres from "postgres";
import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createBulkJob } from "../lib/bulk-import-review.server";
import {
  commitBulkImport,
  undoBulkImport,
  receiveBulkPending,
} from "../lib/bulk-import-commit.server";
import { authorizeBulk, bulkReview, type BulkContext } from "../lib/bulk-import-context.server";
vi.mock("../lib/cloudhike-server-client.server", () => ({ nativeRequestIdentity: vi.fn() }));
it.skipIf(process.env["BULK_DB_TEST"] !== "1")(
  "reviews, commits, receives and reverses real pharmacy and supplier rows inside rollback-only transactions",
  async () => {
    const url = process.env["CLOUDHIKE_DEVELOPMENT_DATABASE_URL"];
    if (!url) throw Error("Development URL required");
    const db = postgres(url, { max: 1, prepare: false });
    try {
      for (const type of ["pharmacy", "supplier"]) {
        const rollback = new Error("rollback verified fixtures");
        await expect(
          db.begin(async (tx) => {
            await tx`select set_config('afyadawa.rpc_definer','on',true)`;
            const [state] =
              await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
            expect(state?.["runtime_environment"]).toBe("development");
            const [business] =
              await tx`select p.id,p.owner_id,b.id branch,c.name category from public.pharmacies p join public.branches b on b.pharmacy_id=p.id and b.is_active join public.categories c on c.pharmacy_id=p.id and c.is_active where p.business_type::text=${type} and public.pharmacy_is_current(p.id) limit 1`;
            expect(business).toBeTruthy();
            const pid = String(business!["id"]),
              branch = String(business!["branch"]);
            const ctx = {
              actor: { id: String(business!["owner_id"]) },
              runtime: {
                db: {
                  begin: async (_mode: string, fn: (q: typeof tx) => Promise<unknown>) => fn(tx),
                },
              },
            } as unknown as BulkContext;
            const name = "Rollback " + randomUUID();
            const job = await createBulkJob(ctx, {
              pharmacyId: pid,
              branchId: branch,
              kind: "paste",
              name: "rollback.csv",
              text:
                "name,quantity,cost_price,selling_price,category_name\n" +
                name +
                ",3,12,20," +
                business!["category"] +
                "\nIncomplete,1,,,",
            });
            const view = await bulkReview(ctx, job.id);
            expect(view.rows.length).toBe(2);
            const committed = await commitBulkImport(ctx, job.id);
            expect(committed["saved"]).toBe(1);
            expect(committed["held"]).toBe(1);
            expect(committed["remaining"]).toBe(1);
            expect((await commitBulkImport(ctx, job.id))["saved"]).toBe(1);
            const [pending] =
              await tx`select id,product_id from public.bulk_import_receipts where job_id=${job.id}::uuid`;
            expect(
              await tx`select id from public.inventory_batches where product_id=${pending!["product_id"]}::uuid`,
            ).toHaveLength(0);
            await receiveBulkPending(
              ctx,
              job.id,
              String(pending!["id"]),
              "VERIFIED-TEST",
              "2035-01-01",
            );
            await receiveBulkPending(
              ctx,
              job.id,
              String(pending!["id"]),
              "VERIFIED-TEST",
              "2035-01-01",
            );
            const batches =
              await tx`select quantity from public.inventory_batches where product_id=${pending!["product_id"]}::uuid`;
            expect(batches).toHaveLength(1);
            expect(batches[0]?.["quantity"]).toBe(3);
            await undoBulkImport(ctx, job.id);
            expect((await bulkReview(ctx, job.id)).job.status).toBe("undone");
            await expect(authorizeBulk(tx, pid, randomUUID())).rejects.toThrow();
            throw rollback;
          }),
        ).rejects.toBe(rollback);
      }
    } finally {
      await db.end();
    }
  },
  180000,
);
