import { readdir, readFile, writeFile } from "node:fs/promises";
import { gzipSync, brotliCompressSync } from "node:zlib";
import postgres from "postgres";
import { registerHooks } from "node:module";
registerHooks({
  resolve(s, c, next) {
    try {
      return next(s, c);
    } catch (e) {
      if (s.startsWith(".") && !/\.\w+$/.test(s)) return next(s + ".ts", c);
      throw e;
    }
  },
});
const label = process.argv[2] || "baseline";
const files = await readdir(".output/public/assets");
const bundles = [];
for (const name of files.filter((n) => n.endsWith(".js"))) {
  const b = await readFile(".output/public/assets/" + name);
  bundles.push({
    name,
    bytes: b.length,
    gzip: gzipSync(b).length,
    brotli: brotliCompressSync(b).length,
  });
}
bundles.sort((a, b) => b.bytes - a.bytes);
const out = {
  label,
  at: new Date().toISOString(),
  bundles: bundles.slice(0, 14),
  totalJs: bundles.reduce((n, b) => n + b.bytes, 0),
};
const db = postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL, {
  max: 1,
  prepare: false,
  connection: { statement_timeout: 30000 },
  onnotice() {},
});
try {
  await db.begin("read only", async (tx) => {
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const [tenant] =
      await tx`select id,owner_id from pharmacies where business_type='pharmacy' order by (select count(*) from products where pharmacy_id=pharmacies.id) desc limit 1`;
    const products =
      await tx`select id,name,is_active,selling_price,cost_price from products where pharmacy_id=${tenant.id}`;
    const batches = await tx`select * from inventory_batches where pharmacy_id=${tenant.id}`;
    out.database = {
      tables: (
        await tx`select count(*) n from information_schema.tables where table_schema='public'`
      )[0].n,
      indexes: (await tx`select count(*) n from pg_indexes where schemaname='public'`)[0].n,
      sizeBytes: (await tx`select pg_database_size(current_database()) n`)[0].n,
      tenantProducts: products.length,
      tenantBatches: batches.length,
    };
    const { canvasRows } = await import("../src/lib/product-canvas.ts");
    const ps = products.map((p) => ({
      ...p,
      stock: 1,
      cost_price: Number(p.cost_price),
      selling_price: Number(p.selling_price),
    }));
    const bs = batches.map((b) => ({
      ...b,
      expiry_date: new Date(b.expiry_date).toISOString().slice(0, 10),
      days_to_expiry: Math.round((Date.parse(b.expiry_date) - Date.now()) / 86400000),
      cost_per_unit: Number(b.cost_per_unit),
    }));
    const bench = () => {
      const timings = [];
      for (let i = 0; i < 12; i++) {
        const start = performance.now();
        canvasRows(ps, bs, "all");
        timings.push(performance.now() - start);
      }
      return (
        timings
          .sort((a, b) => a - b)
          .slice(2, 10)
          .reduce((a, b) => a + b, 0) / 8
      );
    };
    out.canvasRowsMs = bench();
    await tx`select set_config('request.jwt.claim.sub',${tenant.owner_id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
    out.rpcTimings = [];
    for (const name of ["workspace_products", "workspace_batches"]) {
      const values = [];
      for (let i = 0; i < 3; i++) {
        const start = performance.now();
        const result = await tx.unsafe(
          "select public." +
            name +
            "($1::uuid,null" +
            (name === "workspace_products" ? ",false" : "") +
            ",0,999) data",
          [tenant.id],
        );
        values.push({
          ms: Math.round(performance.now() - start),
          rows: result.length,
          bytes: JSON.stringify(result.map((r) => r.data)).length,
        });
      }
      out.rpcTimings.push({ name, runs: values });
    }
    const plan =
      await tx`explain (analyze,buffers,format json) select id from inventory_batches where pharmacy_id=${tenant.id} and quantity>0 and expiry_date>=current_date`;
    out.plan = plan[0]["QUERY PLAN"];
  });
} finally {
  await db.end({ timeout: 2 });
}
await writeFile("tmp/performance-" + label + ".json.local", JSON.stringify(out, null, 2));
console.log(JSON.stringify({ ...out, bundles: out.bundles.slice(0, 5), plan: undefined }));
