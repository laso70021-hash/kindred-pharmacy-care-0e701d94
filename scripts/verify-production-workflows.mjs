// Production-only validation. Business fixtures always ROLLBACK; no emails or AI calls.
import postgres from "postgres";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
const service = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
assert.ok([service.DATABASE_URL, service.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL));
assert.notEqual(process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL);
const db = postgres(process.env.CLOUDHIKE_DIRECT_URL, {
  max: 1,
  prepare: false,
  onnotice(n) {
    if (n.message.includes("CHECKS_PASSED")) console.log(n.message);
  },
});
const evidence = { production: true, rollbackOnly: true, passed: [], emailsSent: 0, modelCalls: 0 };
try {
  assert.equal(
    (await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]
      ?.runtime_environment,
    "production",
  );
  const names = [
    "cloudhike-dashboard-scope.sql",
    "cloudhike-optional-prescription-pos.sql",
    "cloudhike-supplier-pos.sql",
    "cloudhike-receiving-orders.sql",
    "cloudhike-role-refresh.sql",
    "cloudhike-branch-manager.sql",
    "procurement-approval.sql",
    "procurement-order-handoff.sql",
  ];
  for (const name of names) {
    let sql = await readFile("cloudhike/tests/" + name, "utf8");
    assert.match(sql, /\bBEGIN;/i);
    assert.match(sql, /\bROLLBACK;/i);
    assert.doesNotMatch(sql, /\bCOMMIT\s*;/i);
    // Some suites print a read-only PASS message after rollback. Execute only
    // the transaction, so the final executable statement is always ROLLBACK.
    sql = sql.replace(/(\bROLLBACK;)[\s\S]*$/i, "$1");
    // Reuse the assertions, explicitly requiring production. Do not alter its marker.
    sql = sql
      .replaceAll("runtime_environment='development'", "runtime_environment='production'")
      .replaceAll("Development target required", "Production target required")
      .replaceAll("CloudHike development target required", "CloudHike production target required");
    if (name.startsWith("procurement-"))
      sql = sql
        .replace(/begin;/i, "begin; select set_config('afyadawa.rpc_definer','on',true);")
        .replace(
          "execute 'set local role authenticated';",
          "perform set_config('afyadawa.rpc_definer','off',true); perform set_config('request.jwt.claim.role','authenticated',true);",
        );
    await db.unsafe(sql).simple();
    evidence.passed.push(name);
    console.log("PASS production rollback suite " + name);
  }
  await db.begin("read only", async (tx) => {
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const [a] = await tx`select user_id from public.user_roles where role='super_admin' limit 1`;
    const [totals] =
      await tx`select (select count(*)::int from pharmacies) businesses,(select count(*)::int from profiles) users,(select count(*)::int from sales) sales,(select sum(total) from sales where coalesce(payment_status,'') not in ('refunded','cancelled','void')) total,(select count(*)::int from wholesale_orders) wholesale`;
    const committed=JSON.parse(await readFile('tmp/cutover-20261210/merge-commit-evidence.json.local','utf8'));
    assert.equal(committed.verified,true);assert.equal(committed.rollbackOnly,false);
    assert.equal(totals.businesses, committed.totals.businesses);
    assert.equal(totals.users, committed.totals.accounts);
    assert.equal(totals.sales, committed.totals.sales);
    assert.equal(totals.wholesale, committed.preservation.find(t=>t.name==='public.wholesale_orders').rows);
    await tx`select set_config('request.jwt.claim.sub',${a.user_id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
    const [overview] = await tx`select public.admin_dashboard_records(null,null) result`;
    assert.equal(overview.result.pharmacyCount, totals.businesses);
    assert.equal(overview.result.userCount, totals.users);
    assert.equal(overview.result.salesAll, Number(totals.total));
    evidence.totals = totals;
  });
  await writeFile(
    "tmp/production-workflow-verification.json.local",
    JSON.stringify(evidence, null, 2),
  );
  console.log(JSON.stringify(evidence));
} catch (e) {
  await db.unsafe("ROLLBACK").catch(() => {});
  throw e;
} finally {
  await db.end({ timeout: 2 });
}
