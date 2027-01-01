// Branch-owned product removal. Every change is rolled back.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.ok(target && ![process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DATABASE_URL].includes(target));
const db = postgres(target, { max: 1, prepare: false, connect_timeout: 10, onnotice() {} });
const rollback = Error("rollback");
let checks = 0;
const ok = (actual, expected, label) => { assert.deepEqual(actual, expected, label); checks++; };
try {
  await db.begin(async (t) => {
    await t`set local statement_timeout=40000`;
    await t`set local lock_timeout=8000`;
    const service = (user = "") => t`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${user},true)`;
    await service();
    const [state] = await t`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
    assert.equal(state.runtime_environment, "development");
    for (const name of ["0160_branch_product_delete_semantics.sql", "0161_branch_product_removal.sql"])
      if (!(await t`select 1 from afyadawa_primary.extension_migrations where name=${name}`).length)
        await t.unsafe(await readFile(new URL("../cloudhike/migrations/" + name, import.meta.url), "utf8"));
    const call = async (user, business, branch, ids, confirmation = "DELETE", stock = false, request = randomUUID()) => {
      await t`select set_config('afyadawa.rpc_definer','off',true),set_config('request.jwt.claim.sub',${user},true),set_config('request.jwt.claim.role','authenticated',true)`;
      const [r] = await t`select public.delete_inventory_products(${business},${branch},${ids}::uuid[],${stock},${confirmation},${request}) r`;
      await service();
      const { deleted, archived, kept, reasons } = r.r;
      return { deleted, archived, kept, reasons };
    };
    const denied = async (...args) => {
      await assert.rejects(() => t.savepoint(() => call(...args)));
      await service();
      checks++;
    };
    const [admin] = await t`select user_id from user_roles where role='super_admin' limit 1`;
    const [plan] = await t`select id from subscription_plans where slug='enterprise'`;
    const [{ owner_id: owner }] = await t`select owner_id from pharmacies p where business_type='pharmacy' and owner_id is not null and not exists(select 1 from user_roles r where r.user_id=p.owner_id and r.role='super_admin') order by created_at limit 1`;
    const business = randomUUID();
    await service(admin.user_id);
    await t`insert into pharmacies(id,name,owner_id,business_type,status,plan_id,subscription_ends_at) values(${business},'Rollback branch removal',${owner},'pharmacy','active',${plan.id},'2035-01-01')`;
    const branches = await t`insert into branches(pharmacy_id,name,code,is_active,is_main) values(${business},'Main','001',true,true),(${business},'Second','002',true,false),(${business},'Third','003',true,false) returning id`;
    const [a, b, c] = branches.map((x) => x.id);
    const product = async (branch, name) => (await t`insert into products(pharmacy_id,branch_id,name,sku,cost_price,selling_price) values(${business},${branch},${name},${name},1,2) returning id`)[0].id;
    const link = (source, branch, id) => t`insert into afyadawa_private.product_branch_copies(business_id,source_product_id,branch_id,product_id) values(${business},${source},${branch},${id})`;
    const live = async (id) => (await t`select is_active from products where id=${id}`)[0]?.is_active ?? "deleted";

    if (!process.argv.includes("--real")) {
    // The same product in three branches, linked exactly as migration 0158 does.
    const [pa, pb, pc] = [await product(a, "SAME"), await product(b, "SAME"), await product(c, "SAME")];
    await link(pa, a, pa); await link(pa, b, pb); await link(pa, c, pc);
    ok(await call(owner, business, a, [pa], "PREVIEW"), { deleted: 1, archived: 0, kept: 0, reasons: {} }, "preview");
    ok(await live(pa), true, "preview changes nothing");
    ok(await call(owner, business, a, [pb]), { deleted: 0, archived: 0, kept: 1, reasons: { other_branch: 1 } }, "other branch copy refused");
    const request = randomUUID();
    ok((await call(owner, business, a, [pa], "DELETE", false, request)).deleted, 1, "original copy deleted");
    ok((await call(owner, business, a, [pa], "DELETE", false, request)).deleted, 1, "retry returns the first result");
    ok([await live(pa), await live(pb), await live(pc)], ["deleted", true, true], "siblings survive");
    const roots = await t`select distinct source_product_id s from afyadawa_private.product_branch_copies where business_id=${business}`;
    ok([roots.length, [pb, pc].includes(roots[0].s)], [1, true], "siblings keep one shared source");

    // Mixed bulk selection: unused products deleted, stocked ones archived.
    const many = [];
    for (let i = 0; i < 25; i++) { const id = await product(b, "BULK" + i); await link(id, b, id); many.push(id); }
    const stocked = await product(b, "STOCKED"); await link(stocked, b, stocked);
    await t`insert into inventory_batches(pharmacy_id,branch_id,product_id,batch_number,expiry_date,quantity,cost_per_unit) values(${business},${b},${stocked},'B1','2030-01-01',5,1)`;
    ok(await call(owner, business, b, [...many, stocked]), { deleted: 25, archived: 1, kept: 0, reasons: { stock: 1 } }, "bulk");
    ok([await live(many[0]), await live(stocked), await live(pb)], ["deleted", false, true], "bulk outcome");
    ok(Number((await t`select sum(quantity) q from inventory_batches where product_id=${stocked}`)[0].q), 5, "stock record intact");
    ok(await call(owner, business, b, [stocked]), { deleted: 0, archived: 0, kept: 1, reasons: { already_archived: 1 } }, "already archived");

    // Permissions: outsiders and staff of a different branch are refused.
    const [{ id: staff }] = await t`select u.id from profiles u where u.id<>${owner} and not exists(select 1 from user_roles r where r.user_id=u.id and r.role::text in('super_admin','admin')) limit 1`;
    await denied(staff, business, c, [pc]);
    const [role] = await t`insert into pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) values(${business},'branch_delete_test','Branch delete tester','cashier',ARRAY['products.delete']::text[],false) returning id`;
    await t`insert into pharmacy_memberships(pharmacy_id,user_id,role,access_role_id,branch_id,branch_ids,is_active,organization_access) values(${business},${staff},'cashier',${role.id},${b},${[b]},true,false)`;
    await denied(staff, business, c, [pc]);
    ok((await call(staff, business, b, [pb])).deleted, 1, "assigned staff delete in own branch");
    ok(await live(pc), true, "third branch untouched");

    throw rollback;
    }
    // Real development records, previewed per branch (run with --real).
    const real = await t`select p.pharmacy_id,p.branch_id,ph.owner_id,(array_agg(p.id order by p.id))[1:1500] ids from products p join pharmacies ph on ph.id=p.pharmacy_id where ph.business_type='pharmacy' and p.branch_id is not null and p.is_active and p.pharmacy_id<>${business} group by 1,2,3`;
    for (const r of real) {
      const started = Date.now();
      const res = await call(r.owner_id, r.pharmacy_id, r.branch_id, r.ids, "PREVIEW").catch((e) => ({ error: e.message }));
      console.log("real branch", r.ids.length, "selected", Date.now() - started, "ms ->", JSON.stringify(res));
      if (res.error) throw Error(res.error);
      ok(res.deleted + res.archived, r.ids.length, "every selected product can be removed");
    }
    throw rollback;
  });
} catch (e) { if (e !== rollback) { console.error("FAIL after", checks, "checks:", e.message); process.exitCode = 1; } }
finally { await db.end({ timeout: 2 }); }
if (!process.exitCode) console.log("PASS", checks, "checks; all changes rolled back");
process.exit(process.exitCode ?? 0);
