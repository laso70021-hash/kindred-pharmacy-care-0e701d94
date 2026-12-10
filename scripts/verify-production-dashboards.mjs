// Read-only reconciliation of pharmacy, supplier and platform dashboard data.
import postgres from "postgres";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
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
const service = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
assert.ok([service.DATABASE_URL, service.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL));
const db = postgres(process.env.CLOUDHIKE_DIRECT_URL, { max: 1, prepare: false });
try {
  const source = await db.begin("read only", async (tx) => {
    assert.equal(
      (
        await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`
      )[0].runtime_environment,
      "production",
    );
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const businesses =
      await tx`select p.id,p.owner_id,p.business_type,p.status,(select count(*)::int from branches b where b.pharmacy_id=p.id and b.is_active) branches,(select count(*)::int from sales s where s.pharmacy_id=p.id and s.payment_status is distinct from 'refunded') sales,(select coalesce(sum(total),0) from sales s where s.pharmacy_id=p.id and s.payment_status is distinct from 'refunded') total from pharmacies p order by id`;
    const [totals] =
      await tx`select (select count(*)::int from pharmacies) businesses,(select count(*)::int from profiles) users,(select coalesce(sum(total),0) from sales where coalesce(payment_status,'') not in ('refunded','cancelled','void')) sales,(select count(*) from sales)+(select count(*) from purchase_orders)+(select count(*) from wholesale_orders) orders`;
    const [admin] = await tx`select user_id from user_roles where role='super_admin' limit 1`;
    return { businesses, totals, admin: admin.user_id };
  });
  let checks = 0;
  for (const b of source.businesses) {
    if(b.status==='pending'||b.status==='rejected'||b.branches===0){
      assert.equal(b.sales,0,'Unapproved or unconfigured registration must not acquire operational sales');
      await assert.rejects(db.begin('read only',async tx=>{await tx`select set_config('request.jwt.claim.sub',${b.owner_id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;await tx`select dashboard_pos_records(${b.id},null,'1900-01-01','2100-01-01',true)`;}),error=>error.code==='42501');checks++;
      continue;
    }
    if (b.business_type === "supplier") {
      await db.begin("read only", async (tx) => {
        const nested = new Proxy(tx, {
          get(target, key) {
            return key === "begin" ? (fn) => tx.savepoint(fn) : Reflect.get(target, key);
          },
        });
        const result = await executeCloudQuery(
          nested,
          { id: b.owner_id, email: "", version: "read-only-verification", method: "password" },
          {
            kind: "table",
            table: "wholesale_orders",
            operation: "SELECT",
            select:
              "id,total_amount,reviewed_at,wholesale_order_items(id,supplier_product_id,product_name,total_price,quantity)",
            filters: [
              { column: "supplier_id", op: "eq", value: b.id },
              {
                column: "status",
                op: "in",
                value: [
                  "confirmed",
                  "preparing",
                  "dispatched",
                  "in_transit",
                  "delivered",
                  "completed",
                ],
              },
            ],
            requestId: crypto.randomUUID(),
          },
        );
        assert.equal(result.error, null);
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        const [raw] =
          await tx`select coalesce(sum(total_amount),0) total from wholesale_orders where supplier_id=${b.id} and status in ('confirmed','preparing','dispatched','in_transit','delivered','completed')`;
        const wholesale = result.data.reduce((n, r) => n + Number(r.total_amount), 0);
        assert.equal(wholesale, Number(raw.total));
        checks++;
        console.log(
          JSON.stringify({
            supplierConfirmedWholesale: wholesale,
            combinedSupplierSales: wholesale + Number(b.total),
            nativeQueryVerified: true,
          }),
        );
      });
    }
    await db.begin("read only", async (tx) => {
      await tx`select set_config('request.jwt.claim.sub',${b.owner_id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
      const [records] =
        await tx`select dashboard_pos_records(${b.id},null,'1900-01-01','2100-01-01',true) data`;
      assert.equal(records.data.sales.length, b.sales);
      assert.equal(
        records.data.sales.reduce((n, s) => n + Number(s.total), 0),
        Number(b.total),
      );
      checks += 2;
      const [masked] =
        await tx`select dashboard_pos_records(${b.id},null,'1900-01-01','2100-01-01',false) data`;
      assert.ok(
        masked.data.sales.every((s) => s.sale_items.every((i) => !("report_unit_cost" in i))),
      );
      checks++;
      const [today] =
        await tx`select dashboard_pos_records(${b.id},null,'2026-12-05T21:00:00Z','2026-12-06T21:00:00Z',true) data`;
      console.log(
        JSON.stringify({
          business: b.id,
          type: b.business_type,
          allTimeSales: b.sales,
          total: Number(b.total),
          selectedDay: "2026-12-06",
          selectedDaySales: today.data.sales.length,
        }),
      );
    });
    await assert.rejects(
      db.begin("read only", async (tx) => {
        await tx`select set_config('request.jwt.claim.sub',${crypto.randomUUID()},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
        await tx`select dashboard_pos_records(${b.id},null,'1900-01-01','2100-01-01',true)`;
      }),
    );
    checks++;
  }
  await db.begin("read only", async (tx) => {
    await tx`select set_config('request.jwt.claim.sub',${source.admin},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
    const [all] = await tx`select admin_dashboard_records(null,null) data`;
    assert.equal(all.data.pharmacyCount, source.totals.businesses);
    assert.equal(all.data.userCount, source.totals.users);
    assert.equal(all.data.salesAll, Number(source.totals.sales));
    assert.equal(all.data.ordersAll, Number(source.totals.orders));
    checks += 4;
    const [day] = await tx`select admin_dashboard_records('2026-12-06','2026-12-06') data`;
    assert.equal(day.data.pharmacyCount, all.data.pharmacyCount);
    assert.equal(day.data.userCount, all.data.userCount);
    assert.equal(day.data.salesAll, all.data.salesAll);
    checks += 3;
  });
  console.log(JSON.stringify({ readOnly: true, checks, platform: source.totals }));
} finally {
  await db.end({ timeout: 1 });
}
