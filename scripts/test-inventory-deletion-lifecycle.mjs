import assert from "node:assert/strict";
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
registerHooks({
  resolve(s, c, n) {
    try {
      return n(s, c);
    } catch (e) {
      if (e.code === "ERR_MODULE_NOT_FOUND" && s.startsWith(".") && !s.endsWith(".ts"))
        return n(s + ".ts", c);
      throw e;
    }
  },
});
const { executeCloudQuery } = await import("../src/lib/cloudhike-query.server.ts");
const url = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, "1");
assert.ok(
  url && ![process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DATABASE_URL].includes(url),
);
const db = postgres(url, {
    max: 1,
    prepare: false,
    onnotice() {},
    connection: { statement_timeout: 300000 },
  }),
  rollback = Error("Verified rollback");
const count = Number(process.env.DELETION_TEST_ROWS ?? 3317);
assert.ok(count >= 1 && count <= 5000);
try {
  assert.equal(
    (await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]
      .runtime_environment,
    "development",
  );
  try {
    await db.begin(async (t) => {
      const nested = new Proxy(t, {
        get(v, k) {
          return k === "begin" ? (fn) => t.savepoint(fn) : Reflect.get(v, k);
        },
      });
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      const [admin] = await t`select user_id from user_roles where role='super_admin' limit 1`;
      const [owner] =
        await t`select owner_id from pharmacies where business_type='pharmacy' and owner_id is not null and not exists(select 1 from user_roles r where r.user_id=pharmacies.owner_id and r.role='super_admin') limit 1`;
      const [plan] = await t`select id from subscription_plans where slug='enterprise'`;
      await t`select set_config('request.jwt.claim.sub',${admin.user_id},true)`;
      const business = randomUUID(),
        prefix = randomUUID();
      await t`insert into pharmacies(id,name,owner_id,business_type,status,plan_id,subscription_ends_at)values(${business},'Rollback deletion lifecycle',${owner.owner_id},'pharmacy','active',${plan.id},'2035-01-01')`;
      const [branch] =
        await t`insert into branches(pharmacy_id,name,code,is_active,is_main)values(${business},'Main','001',true,true)returning id`;
      const rpc = async (name, args) => {
        const start = Date.now();
        try {
          const r = await executeCloudQuery(
            nested,
            { id: owner.owner_id, email: "", method: "password", version: "lifecycle-test" },
            { kind: "rpc", name, args, requestId: randomUUID() },
          );
          console.log(
            JSON.stringify({ name, confirmation: args._confirmation, ms: Date.now() - start }),
          );
          return r.data;
        } catch (e) {
          console.log(
            JSON.stringify({
              name,
              ms: Date.now() - start,
              code: e.code,
              message: e.message,
              where: e.where,
            }),
          );
          throw e;
        }
      };
      const rows = Array.from({ length: count }, (_, i) => ({
        Code: prefix + "-" + i,
        "Product Name": "Lifecycle " + prefix + " " + i,
        "Buy Price": "100",
        "Sell Price": "150",
        Quantity: "5",
      }));
      const input = {
        _business: business,
        _branch: branch.id,
        _kind: "stock",
        _rows: rows,
        _defaults: { batch_number: "LIFECYCLE-" + prefix, expiry_date: "2028-11-12" },
        _feature: "custom_imports",
      };
      const save = async () => {
        const p = await rpc("enterprise_import_preview", input);
        assert.equal(p.valid, true);
        return await rpc("enterprise_commit_import", {
          ...input,
          _revision: p.revision,
          _request: randomUUID(),
        });
      };
      await save();
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      const ids = (await t`select id from products where pharmacy_id=${business}`).map((p) => p.id);
      assert.equal(ids.length, count);
      const [clock] = await t`select clock_timestamp()::text at, current_date::text date_key`;
      const reportInput = {
        _pharmacy: business,
        _branch: branch.id,
        _report: "current-stock-value",
        _from: clock.date_key,
        _to: clock.date_key,
      };
      const beforeFacts = await rpc("operational_report_facts", reportInput);
      assert.equal(beforeFacts.batches.length, count);
      assert.equal(
        beforeFacts.batches.reduce((n, b) => n + Number(b.value), 0),
        count * 500,
      );
      const del = {
        _business: business,
        _branch: branch.id,
        _ids: ids,
        _remove_unused_stock: true,
        _confirmation: "PREVIEW",
        _request: randomUUID(),
      };
      const p = await rpc("delete_inventory_products", del);
      assert.equal(p.deleted, count);
      const result = await rpc("delete_inventory_products", {
        ...del,
        _confirmation: "DELETE",
        _request: randomUUID(),
      });
      assert.equal(result.deleted, count);
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      const [empty] =
        await t`select count(*)::int n,coalesce(sum(quantity*cost_per_unit),0)::numeric value from inventory_batches where pharmacy_id=${business}`;
      assert.equal(empty.n, 0);
      assert.equal(Number(empty.value), 0);
      const valuation = await rpc("inventory_valuation_at", {
        _pharmacy: business,
        _branch: branch.id,
        _at: new Date().toISOString(),
      });
      assert.equal(Number(valuation.total), 0);
      assert.equal(valuation.rows.length, 0);
      const emptyFacts = await rpc("operational_report_facts", reportInput);
      assert.equal(emptyFacts.batches.length, 0);
      assert.equal(emptyFacts.products.length, 0);
      assert.equal(emptyFacts.movements.length, 0);
      const historical = await rpc("inventory_valuation_at", {
        _pharmacy: business,
        _branch: branch.id,
        _at: clock.at,
      });
      assert.equal(Number(historical.total), count * 500, "Past valuation must remain auditable");
      await save();
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      const [restored] =
        await t`select count(*)::int n,sum(quantity)::numeric quantity from inventory_batches where pharmacy_id=${business}`;
      assert.equal(restored.n, count);
      assert.equal(Number(restored.quantity), count * 5);
      assert.equal(
        Number((await t`select count(*) n from products where pharmacy_id=${business}`)[0].n),
        count,
      );
      const restoredFacts = await rpc("operational_report_facts", reportInput);
      assert.equal(restoredFacts.batches.length, count);
      assert.equal(
        restoredFacts.batches.reduce((n, b) => n + Number(b.value), 0),
        count * 500,
      );
      const repeatedPreview = await rpc("enterprise_import_preview", input);
      assert.equal(
        repeatedPreview.valid,
        false,
        "The second copy must be blocked before stock changes",
      );
      assert.match(JSON.stringify(repeatedPreview), /already|duplicate|imported/i);
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      assert.equal(
        Number(
          (await t`select sum(quantity) q from inventory_batches where pharmacy_id=${business}`)[0]
            .q,
        ),
        count * 5,
      );
      console.log(
        "PASS full deletion/reimport lifecycle: " + count + " rows; no production changes",
      );
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
} finally {
  await db.end({ timeout: 2 });
}
