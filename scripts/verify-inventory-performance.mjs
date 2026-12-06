import postgres from "postgres";
import { registerHooks } from "node:module";
import { randomUUID } from "node:crypto";
registerHooks({
  resolve(s, c, next) {
    try {
      return next(s, c);
    } catch (e) {
      if (s.startsWith(".") && !/\.(ts|tsx|js|mjs|json)$/.test(s)) return next(s + ".ts", c);
      throw e;
    }
  },
});
const { executeCloudQuery } = await import("../src/lib/cloudhike-query.server.ts");
const db = postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL, {
  max: 3,
  prepare: false,
  connection: { default_transaction_read_only: "on", statement_timeout: 20000 },
  onnotice() {},
});
try {
  const tenants = await db.begin(async (tx) => {
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    return tx`select p.id,p.owner_id,p.business_type,a.email from pharmacies p join auth.users a on a.id=p.owner_id order by (select count(*) from products where pharmacy_id=p.id) desc`;
  });
  await Promise.all(tenants.flatMap(t=>["workspace_products", "workspace_batches"].map(async name => {
    const start = performance.now();
    const result = await executeCloudQuery(
      db,
      { id: t.owner_id, email: t.email },
      {
        kind: "rpc",
        name,
        args: {
          _pharmacy: t.id,
          _branches: null,
          _from: 0,
          _to: 999,
          ...(name === "workspace_products" ? { _catalogue: false } : {}),
        },
        requestId: randomUUID(),
      },
    );
    if (result.error || !Array.isArray(result.data) || result.data.some(row=>row.pharmacy_id!==t.id))
      throw Error("Unexpected native adapter result");
    console.log(
      JSON.stringify({
        name,
        businessType:t.business_type,
        rows: result.data.length,
        durationMs: Math.round(performance.now() - start),
        readOnly: true,
      }),
    );
  })));
  const [count] = await db`select count(*) n from afyadawa_primary.file_links`;
  console.log(JSON.stringify({ privateStorageLinks: Number(count.n) }));
} catch (e) {
  console.error({ code: e.code, message: e.message });
  process.exitCode = 1;
} finally {
  await db.end({ timeout: 2 });
}
