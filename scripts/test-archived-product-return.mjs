// Archived products return when stock arrives again. Every change is rolled back.
// Pass --before to show the behaviour without migration 0162.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.ok(target && ![process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DATABASE_URL].includes(target));
const db = postgres(target, { max: 1, prepare: false, connect_timeout: 10, onnotice() {} }), rollback = Error("rollback");
const results = [];
try {
  await db.begin(async (t) => {
    await t`set local statement_timeout=25000`; await t`set local lock_timeout=8000`;
    const service = (user = "") => t`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${user},true)`;
    await service();
    assert.equal((await t`select runtime_environment r from afyadawa_primary.workspace_state where singleton`)[0].r, "development");
    const name = "0162_restore_archived_products_on_receipt.sql";
    if (!process.argv.includes("--before") && !(await t`select 1 from afyadawa_primary.extension_migrations where name=${name}`).length)
      await t.unsafe(await readFile(new URL("../cloudhike/migrations/" + name, import.meta.url), "utf8"));
    const [admin] = await t`select user_id from user_roles where role='super_admin' limit 1`;
    const [plan] = await t`select id from subscription_plans where slug='enterprise'`;
    for (const type of ["pharmacy", "supplier"]) {
      const [{ owner_id: owner }] = await t`select owner_id from pharmacies p where business_type::text=${type} and owner_id is not null and not exists(select 1 from user_roles r where r.user_id=p.owner_id and r.role='super_admin') order by created_at limit 1`;
      const as = async (run) => { await t`select set_config('afyadawa.rpc_definer','off',true),set_config('request.jwt.claim.sub',${owner},true),set_config('request.jwt.claim.role','authenticated',true)`; const r = await run(); await service(); return r; };
      const business = randomUUID(), code = randomUUID();
      await service(admin.user_id);
      await t`insert into pharmacies(id,name,owner_id,business_type,status,plan_id,subscription_ends_at) values(${business},'Rollback return test',${owner},${type},'active',${plan.id},'2035-01-01')`;
      const [a, b] = (await t`insert into branches(pharmacy_id,name,code,is_active,is_main) values(${business},'Main','001',true,true),(${business},'Second','002',true,false) returning id`).map((x) => x.id);
      const load = async (branch, batch) => {
        const rows = [{ Code: code, "Product Name": "Return " + code, "Buy Price": "100", "Sell Price": "150", Quantity: "5" }], defaults = { batch_number: batch, expiry_date: "2029-11-12" };
        const [{ p }] = await as(() => t`select public.enterprise_import_preview(_business=>${business},_branch=>${branch},_kind=>'stock',_rows=>${t.json(rows)},_defaults=>${t.json(defaults)},_feature=>'custom_imports') p`);
        assert.equal(p.valid, true, JSON.stringify(p).slice(0, 400));
        await as(() => t`select public.enterprise_commit_import(_business=>${business},_branch=>${branch},_kind=>'stock',_rows=>${t.json(rows)},_defaults=>${t.json(defaults)},_feature=>'custom_imports',_revision=>${p.revision},_request=>${randomUUID()})`);
      };
      const find = (branch) => t`select id,is_active from products where pharmacy_id=${business} and source_catalogue_code=${code} and branch_id is not distinct from ${type === "pharmacy" ? branch : null}`;
      const remove = async (branch, id) => (await as(() => t`select public.delete_inventory_products(${business},${branch},${[id]}::uuid[],false,'DELETE',${randomUUID()}) r`))[0].r;
      await load(a, "FIRST");
      if (type === "pharmacy") await load(b, "OTHER");
      const [p] = await find(a);
      assert.equal((await remove(a, p.id)).archived, 1);
      if (type === "pharmacy") { const [o] = await find(b); assert.equal((await remove(b, o.id)).archived, 1); }
      await load(a, "SECOND");
      const again = await find(a);
      results.push([type + ": re-import keeps one product", again.length === 1 && again[0].id === p.id]);
      results.push([type + ": re-imported product is active", again[0].is_active === true]);
      if (type === "pharmacy") results.push(["pharmacy: other branch stays archived", (await find(b))[0].is_active === false]);
      assert.equal((await remove(a, p.id)).archived, 1);
      await t`insert into inventory_batches(pharmacy_id,branch_id,product_id,batch_number,expiry_date,quantity,cost_per_unit) values(${business},${a},${p.id},'DELIVERY','2030-01-01',3,1)`;
      results.push([type + ": delivery or transfer restores it", (await find(a))[0].is_active === true]);
    }
    throw rollback;
  });
} catch (e) { if (e !== rollback) { console.error("ERROR", e.message); process.exitCode = 1; } }
finally { await db.end({ timeout: 2 }); }
for (const [label, pass] of results) console.log(pass ? "PASS" : "FAIL", label);
if (results.some(([, p]) => !p)) process.exitCode = 1;
