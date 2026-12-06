import postgres from "postgres";
import { readFile, writeFile } from "node:fs/promises";
const db = postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL, {
  max: 1,
  prepare: false,
  connection: { statement_timeout: 60000 },
  onnotice() {},
});
const metrics = [];
try {
  await db.begin(async (tx) => {
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    if (
      !(
        await tx`select 1 from afyadawa_primary.workspace_state where singleton and runtime_environment='development'`
      ).length
    )
      throw Error("Development required");
    const [tenant] =
      await tx`select id,owner_id from pharmacies where business_type='pharmacy' order by (select count(*) from products where pharmacy_id=pharmacies.id) desc limit 1`;
    const branches =
      await tx`select id from branches where pharmacy_id=${tenant.id} order by is_main desc,id`;
    const [staff] =
      await tx`select id from profiles where id<>${tenant.owner_id} and not exists(select 1 from user_roles where user_id=profiles.id and role='super_admin') and not exists(select 1 from pharmacies where owner_id=profiles.id) limit 1`;
    if (!staff || branches.length < 2) throw Error("Scope audit prerequisites missing");
    const [role] =
      await tx`insert into pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions) values(${tenant.id},'performance-rollback','Performance rollback audit','manager',array['inventory.view','products.view']) returning id`;
    await tx`insert into pharmacy_memberships(pharmacy_id,user_id,role,is_active,employment_status,access_role_id,branch_id,branch_ids,organization_access,branch_permissions) values(${tenant.id},${staff.id},'manager',true,'active',${role.id},${branches[0].id},${[branches[0].id]}::uuid[],false,'{}') on conflict(pharmacy_id,user_id) do update set role='manager',is_active=true,employment_status='active',access_role_id=excluded.access_role_id,branch_id=excluded.branch_id,branch_ids=excluded.branch_ids,organization_access=false,branch_permissions='{}'`;
    const cases = [
      ["owner products", tenant.owner_id, "workspace_products", null, false],
      ["owner batches", tenant.owner_id, "workspace_batches", null],
      ["owner catalogue", tenant.owner_id, "workspace_products", null, true],
      ["staff products", staff.id, "workspace_products", [branches[0].id], false],
      ["staff batches", staff.id, "workspace_batches", [branches[0].id]],
      ["denied organization", staff.id, "workspace_batches", null],
      ["denied branch", staff.id, "workspace_batches", [branches[1].id]],
    ];
    async function run(c) {
      await tx`select set_config('request.jwt.claim.sub',${c[1]},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
      const start = performance.now();
      let data;
      try {
        data = await tx.savepoint(async (sp) => {
          const args = c[2] === "workspace_products" ? [tenant.id, c[3], c[4]] : [tenant.id, c[3]];
          return sp.unsafe(
            "select * from public." +
              c[2] +
              "($1::uuid,$2::uuid[]" +
              (c[2] === "workspace_products" ? ",$3::boolean" : "") +
              ")",
            args,
          );
        });
      } catch (e) {
        data = { error: e.code, message: e.message };
      }
      return { data, ms: Math.round(performance.now() - start) };
    }
    const old = [];
    for (const c of cases) {
      old.push(await run(c));
      console.log("Captured baseline: " + c[0]);
    }
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    await tx.unsafe(
      await readFile("cloudhike/migrations/0048_inventory_permission_plans.sql", "utf8"),
    );
    for (let i = 0; i < cases.length; i++) {
      const current = await run(cases[i]);
      if (JSON.stringify(current.data) !== JSON.stringify(old[i].data))
        throw Error("Output/denial changed: " + cases[i][0]);
      metrics.push({
        case: cases[i][0],
        beforeMs: old[i].ms,
        afterMs: current.ms,
        rows: Array.isArray(current.data) ? current.data.length : 0,
        denied: !Array.isArray(current.data),
      });
    }
    await tx`select set_config('request.jwt.claim.sub','',true),set_config('afyadawa.rpc_definer','off',true)`;
    try {
      await tx.savepoint((sp) => sp`select * from workspace_batches(${tenant.id},null)`);
      throw Error("Anonymous inventory accepted");
    } catch (e) {
      if (e.message === "Anonymous inventory accepted") throw e;
    }
    await writeFile(
      "tmp/performance-inventory-sql-comparison.json.local",
      JSON.stringify(metrics, null, 2),
    );
    console.log(JSON.stringify(metrics));
    throw Object.assign(
      Error("Equivalence, branch/cost denials and anonymous tests passed; fixtures rolled back"),
      { passed: true },
    );
  });
} catch (e) {
  if (e.passed) console.log(e.message);
  else {
    console.error({ code: e.code, message: e.message });
    process.exitCode = 1;
  }
} finally {
  await db.end({ timeout: 2 });
}
