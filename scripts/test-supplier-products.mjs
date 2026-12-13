// Isolated development fixtures. No real accounts, emails, products or stock persist.
import postgres from "postgres";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
registerHooks({
  resolve(s, c, next) {
    try {
      return next(s, c);
    } catch (e) {
      if (e.code === "ERR_MODULE_NOT_FOUND" && s.startsWith(".") && !s.endsWith(".ts"))
        return next(s + ".ts", c);
      throw e;
    }
  },
});
const { nativeAccounts } = await import("../src/lib/native-accounts.server.ts");
const { executeCloudQuery } = await import("../src/lib/cloudhike-query.server.ts");
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, "1");
const url = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.ok(url);
assert.notEqual(url, process.env.CLOUDHIKE_DIRECT_URL);
const db = postgres(url, {
    max: 1,
    prepare: false,
    onnotice() {},
    connection: { statement_timeout: 60000 },
  }),
  rollback = Error("ROLLBACK_SUPPLIER_PRODUCTS");
let checks = 0;
try {
  await db.begin(async (tx) => {
    assert.equal(
      (
        await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`
      )[0].runtime_environment,
      "development",
    );
    const nested = new Proxy(tx, {
      get: (target, key) => (key === "begin" ? (fn) => tx.savepoint(fn) : Reflect.get(target, key)),
    });
    const accounts = nativeAccounts({
      db: nested,
      project: process.env.CLOUDHIKE_SOURCE_PROJECT_ID,
      identityKey: process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,
      lookupKey: process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,
      origin: "http://127.0.0.1:5173",
      send: async () => {},
    });
    const user = async (name) =>
      (
        await accounts.signUp({
          email: randomUUID() + "@supplier-form.invalid",
          password: randomUUID() + "Aa9!",
          fullName: name,
        })
      ).user.id;
    const admin = await user("Rollback admin"),
      owner = await user("Rollback owner"),
      outsider = await user("Rollback other owner");
    const claim = async (id) =>
      tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('request.jwt.claims',${JSON.stringify({ sub: id, role: "authenticated" })},true)`;
    await claim(admin);
    await tx`insert into user_roles(user_id,role) values(${admin},'super_admin') on conflict do nothing`;
    const [plan] =
      await tx`select id from subscription_plans where is_active is not false order by slug limit 1`;
    const [business] =
      await tx`insert into pharmacies(name,owner_id,business_type,status,plan_id,trial_ends_at,billing_choice) values('Rollback supplier form',${owner},'supplier','trial',${plan.id},now()+interval '30 days','trial') returning id`;
    const [branch] =
      await tx`insert into branches(pharmacy_id,name,code,is_main,is_active) values(${business.id},'Rollback','001',true,true) returning id`;
    const actor = (id) => ({ id, email: "", version: "supplier-form-test", method: "password" });
    const rpc = async (who, name, args) =>
      (
        await executeCloudQuery(nested, actor(who), {
          requestId: randomUUID(),
          kind: "rpc",
          name,
          args,
        })
      ).data;
    const save = async (row, id = null, who = owner) =>
      rpc(who, "save_business_entry", {
        _pharmacy: business.id,
        _module: "products",
        _row: row,
        _id: id,
      });
    const row = {
      name: "Rollback supplier stockable",
      sku: "AF-" + randomUUID(),
      barcode: "",
      category_name: "MEDICINES",
      product_type: "Stockable",
      unit_of_measurement: "piece",
      selling_price: "0",
      cost_price: "0",
      min_stock_level: "0",
      quantity: "",
      catalogue_only: "true",
    };
    const id = await save(row);
    assert.ok(id);
    checks++;
    await claim(admin);
    let [stored] = await tx`select * from products where id=${id}`;
    assert.equal(stored.product_type, "Stockable");
    assert.equal(stored.sku, row.sku);
    assert.equal(Number(stored.selling_price), 0);
    checks++;
    assert.equal(
      (
        await tx`select count(*)::int n from categories where pharmacy_id=${business.id} and name='MEDICINES'`
      )[0].n,
      1,
    );
    checks++;
    assert.equal(
      (await tx`select count(*)::int n from inventory_batches where product_id=${id}`)[0].n,
      0,
    );
    checks++;
    assert.equal(await save(row), id);
    checks++;
    await save({ ...row, selling_price: "5100", cost_price: "2800" }, id);
    assert.equal(await save(row), id);
    checks++;
    await claim(admin);
    const [priceAfterRetry] =
      await tx`select selling_price,cost_price from products where id=${id}`;
    assert.equal(Number(priceAfterRetry.selling_price), 5100);
    assert.equal(Number(priceAfterRetry.cost_price), 2800);
    checks++;
    await assert.rejects(save({ ...row, sku: "AF-" + randomUUID() }), /already exists/);
    checks++;
    const serviceRow = {
      ...row,
      name: "Rollback supplier service",
      sku: "AF-" + randomUUID(),
      category_name: "NON PHARMACEUTICALS",
      product_type: "Service",
      description: "Preserve service description",
      barcode: "SRV-" + randomUUID(),
    };
    const service = await save(serviceRow);
    await claim(admin);
    assert.equal(
      (await tx`select product_type from products where id=${service}`)[0].product_type,
      "Service",
    );
    checks++;
    const legacy = {
      ...serviceRow,
      name: "Updated service name",
      selling_price: "2500",
      cost_price: "1200",
    };
    delete legacy.product_type;
    await save(legacy, service);
    await claim(admin);
    [stored] = await tx`select * from products where id=${service}`;
    assert.equal(stored.product_type, "Service");
    assert.equal(stored.barcode, serviceRow.barcode);
    assert.equal(stored.description, serviceRow.description);
    assert.equal(Number(stored.selling_price), 2500);
    checks++;
    await assert.rejects(
      save({
        ...row,
        product_type: "Invalid",
        name: "Rollback invalid",
        sku: "AF-" + randomUUID(),
      }),
    );
    checks++;
    await assert.rejects(
      save({
        ...row,
        category_name: "Missing custom category",
        name: "Rollback category",
        sku: "AF-" + randomUUID(),
      }),
      /category/i,
    );
    checks++;
    await assert.rejects(
      save({ ...row, product_type: "Service" }),
      /already exists|different Type/,
    );
    checks++;
    await assert.rejects(
      save({ ...row, name: "Cross tenant write", sku: "AF-" + randomUUID() }, id, outsider),
    );
    checks++;
    await claim(owner);
    await assert.rejects(
      tx.savepoint(
        () =>
          tx`select save_business_entry(${business.id},'batches',${tx.json({ product_sku: serviceRow.sku, branch_code: "001", batch_number: "NO-SERVICE-STOCK", quantity: "1", cost_per_unit: "0", expiry_date: "2029-12-31" })},NULL)`,
      ),
      /Service items/,
    );
    checks++;
    const [batch] =
      await tx`select save_business_entry(${business.id},'batches',${tx.json({ product_sku: row.sku, branch_code: "001", batch_number: "KEEP-HISTORY", quantity: "5", cost_per_unit: "100", expiry_date: "2029-12-31" })},NULL) id`;
    await assert.rejects(save({ ...row, product_type: "Service" }, id), /must stay Stockable/);
    checks++;
    await claim(admin);
    assert.equal(
      (await tx`select quantity from inventory_batches where id=${batch.id}`)[0].quantity,
      5,
    );
    checks++;
    const config = await rpc(admin, "admin_save_enterprise", {
      _business: business.id,
      _revision: 0,
      _payload: { features: ["custom_imports", "custom_pricing"], price_tzs: 1, max_branches: 2 },
      _request: randomUUID(),
    });
    const preview = async (kind, rows) =>
      rpc(owner, "enterprise_import_preview", {
        _business: business.id,
        _branch: branch.id,
        _kind: kind,
        _rows: rows,
        _defaults: { batch_number: "TEST", expiry_date: "2029-12-31" },
        _feature: "custom_imports",
      });
    const source = [
      {
        "Product Name": "Custom import service",
        Barcode: "IMP-" + randomUUID(),
        Category: "COSMETICS",
        "Min Stock": "0",
        Type: "Service",
      },
    ];
    const p = await preview("products", source);
    assert.equal(p.valid, true, JSON.stringify(p.rows));
    assert.equal(p.rows[0].product_type, "Service");
    checks++;
    const request = randomUUID(),
      args = {
        _business: business.id,
        _branch: branch.id,
        _kind: "products",
        _rows: source,
        _defaults: { batch_number: "TEST", expiry_date: "2029-12-31" },
        _feature: "custom_imports",
        _revision: config.revision,
        _request: request,
      };
    await rpc(owner, "enterprise_commit_import", args);
    await rpc(owner, "enterprise_commit_import", args);
    await claim(admin);
    assert.equal(
      (
        await tx`select count(*)::int n from products where pharmacy_id=${business.id} and name='Custom import service' and product_type='Service'`
      )[0].n,
      1,
    );
    checks++;
    const blocked = await preview("stock", [
      {
        Code: serviceRow.sku,
        "Product Name": legacy.name,
        "Buy Price": "1",
        "Sell Price": "2",
        Quantity: "1",
      },
    ]);
    assert.equal(blocked.valid, false);
    assert.match(blocked.rows[0].errors.join(" "), /Service items/);
    checks++;
    const history = await preview("products", [
      {
        "Product Name": row.name,
        Barcode: "",
        Category: "MEDICINES",
        "Min Stock": "0",
        Type: "Service",
      },
    ]);
    assert.equal(history.valid, false);
    assert.match(history.rows[0].errors.join(" "), /must stay Stockable/);
    checks++;
    await claim(admin);
    const catalogue = await rpc(owner, "workspace_products", {
      _pharmacy: business.id,
      _branches: null,
      _catalogue: true,
      _from: 0,
      _to: 49,
    });
    assert.equal(catalogue.find((p) => p.id === service).product_type, "Service");
    checks++;
    await claim(admin);
    await tx`update pharmacies set trial_ends_at=now()-interval '1 day' where id=${business.id}`;
    await assert.rejects(save({ ...row, name: "Expired write", sku: "AF-" + randomUUID() }));
    checks++;
    throw rollback;
  });
} catch (e) {
  if (e !== rollback) throw e;
} finally {
  await db.end({ timeout: 2 });
}
console.log(JSON.stringify({ passed: checks, rolledBack: true, emailsSent: 0 }));
