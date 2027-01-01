// Each pharmacy branch owns its own products. Every change is rolled back.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.ok(target && ![process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DATABASE_URL].includes(target));
const db = postgres(target, { max: 1, prepare: false, connect_timeout: 10, onnotice() {} }), rollback = Error("rollback");
const results = [], check = (label, pass) => results.push([label, pass]);
try {
  await db.begin(async (t) => {
    await t`set local statement_timeout=20000`; await t`set local lock_timeout=8000`;
    const service = (user = "") => t`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${user},true)`;
    await service();
    assert.equal((await t`select runtime_environment r from afyadawa_primary.workspace_state where singleton`)[0].r, "development");
    const [admin] = await t`select user_id from user_roles where role='super_admin' limit 1`;
    const [plan] = await t`select id from subscription_plans where slug='enterprise'`;
    const [{ owner_id: owner }] = await t`select owner_id from pharmacies p where business_type::text='pharmacy' and owner_id is not null and not exists(select 1 from user_roles r where r.user_id=p.owner_id and r.role='super_admin') order by created_at limit 1`;
    const as = async (run) => { await t`select set_config('afyadawa.rpc_definer','off',true),set_config('request.jwt.claim.sub',${owner},true),set_config('request.jwt.claim.role','authenticated',true)`; const r = await run(t); await service(); return r; };
    const refused = async (label, run) => { let error; await t.savepoint(async () => { await as(run); }).catch((e) => { error = e; }); await service(); check(label + (error ? ` (${error.message.slice(0, 60)})` : ""), !!error); };
    const business = randomUUID();
    await service(admin.user_id);
    await t`insert into pharmacies(id,name,owner_id,business_type,status,plan_id,subscription_ends_at) values(${business},'Rollback independence test',${owner},'pharmacy','active',${plan.id},'2035-01-01')`;
    const [a, b] = await t`insert into branches(pharmacy_id,name,code,is_active,is_main) values(${business},'Main','001',true,true),(${business},'Second','002',true,false) returning id,code`;
    const row = (branch, price) => ({ name: "Independent medicine", sku: "SAME-SKU", strength: "10mg", unit_of_measurement: "tablet", dosage_form: "Tablet", generic_name: "", brand_name: "", packaging: "", selling_price: String(price), cost_price: "5", quantity: "0", branch_code: branch.code });
    const save = (branch, price, id = null) => as(async (q) => (await q`select public.save_business_entry(${business},'products',${q.json(row(branch, price))},${id}) id`)[0].id);
    const list = (branch) => as((q) => q`select p->>'id' id,(p->>'selling_price')::numeric price from public.workspace_products(${business},${[branch.id]}::uuid[],false,0,999) p`);
    const pa = await save(a, 10), pb = await save(b, 20);
    check("same code makes a separate product in each branch", pa !== pb);
    const ids = async (x) => (await list(x)).map((p) => p.id);
    check("each branch lists only its own product", JSON.stringify([await ids(a), await ids(b)]) === JSON.stringify([[pa], [pb]]));
    await save(a, 99, pa);
    check("price change stays in one branch", Number((await list(a))[0].price) === 99 && Number((await list(b))[0].price) === 20);
    const receive = (q, product, branch) => q`insert into public.inventory_batches(pharmacy_id,branch_id,product_id,batch_number,expiry_date,quantity,cost_per_unit) values(${business},${branch.id},${product},${randomUUID()},'2030-01-01',5,1)`;
    await service(); await receive(t, pa, a); await receive(t, pb, b);
    await refused("stock for another branch's product is refused", async () => { await service(); await receive(t, pb, a); });
    await refused("moving a product between branches is refused", async () => { await service(); await t`update products set branch_id=${b.id} where id=${pa}`; });
    await refused("selling another branch's product is refused", (q) => q`select public.create_sale(${business},${a.id},${q.json([{ product_id: pb, quantity: 1 }])},'cash',0,null)`);
    await as((q) => q`select public.delete_inventory_products(${business},${a.id},${[pa]}::uuid[],false,'DELETE',${randomUUID()})`);
    const [left] = await t`select is_active from products where id=${pb}`;
    check("removing in one branch leaves the other active with its stock", left.is_active === true && Number((await t`select sum(quantity) q from inventory_batches where product_id=${pb}`)[0].q) === 5);
    throw rollback;
  });
} catch (e) { if (e !== rollback) { console.error("ERROR", e.message); process.exitCode = 1; } }
finally { await db.end({ timeout: 2 }); }
for (const [label, pass] of results) console.log(pass ? "PASS" : "FAIL", label);
if (results.some(([, p]) => !p)) process.exitCode = 1;
