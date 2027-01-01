import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import postgres from "postgres";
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
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, "1");
assert.ok(
  target &&
    ![process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DATABASE_URL].includes(target),
);
const db = postgres(target, {
    max: 1,
    prepare: false,
    onnotice() {},
    connection: { statement_timeout: 300000 },
  }),
  rollback = Error("Verified rollback");
let checks = 0;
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
      const rpc = async (user, name, args) =>
        (
          await executeCloudQuery(
            nested,
            { id: user, email: "", version: "deletion-test", method: "password" },
            { kind: "rpc", name, args, requestId: randomUUID() },
          )
        ).data;
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      const [admin] = await t`select user_id from user_roles where role='super_admin' limit 1`;
      const [plan] = await t`select id from subscription_plans where slug='enterprise'`;
      const sources =
        await t`select distinct on(business_type) owner_id,business_type from pharmacies p where owner_id is not null and not exists(select 1 from user_roles r where r.user_id=p.owner_id and r.role='super_admin') order by business_type,created_at`;
      for (const source of sources.filter((x) => !process.argv[2] || x.business_type === process.argv[2])) {
        await t`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${admin.user_id},true)`;
        const business = randomUUID(),
          code = randomUUID();
        await t`insert into pharmacies(id,name,owner_id,business_type,status,plan_id,subscription_ends_at)values(${business},'Rollback delete test',${source.owner_id},${source.business_type},'active',${plan.id},'2035-01-01')`;
        const [branch] =
          await t`insert into branches(pharmacy_id,name,code,is_active,is_main)values(${business},'Main','001',true,true)returning id`;
        const [other] =
          await t`insert into branches(pharmacy_id,name,code,is_active,is_main)values(${business},'Other','002',true,false)returning id`;
        const owned = source.business_type === 'pharmacy' ? branch.id : null;
        const args = {
          _business: business,
          _branch: branch.id,
          _kind: "stock",
          _rows: [
            {
              Code: code,
              "Product Name": "Delete test " + code,
              "Buy Price": "100",
              "Sell Price": "150",
              Quantity: "5",
            },
          ],
          _defaults: { batch_number: "TEST-" + code, expiry_date: "2028-11-12" },
          _feature: "custom_imports",
        };
        const save = async () => {
          const p = await rpc(source.owner_id, "enterprise_import_preview", args);
          assert.equal(p.valid, true);
          return await rpc(source.owner_id, "enterprise_commit_import", {
            ...args,
            _revision: p.revision,
            _request: randomUUID(),
          });
        };
        const receipt = await save();
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        let [product] = await t`select id from products where pharmacy_id=${business}`;
        const del = {
          _business: business,
          _branch: branch.id,
          _ids: [product.id],
          _remove_unused_stock: false,
          _confirmation: "PREVIEW",
          _request: randomUUID(),
        };
        // A catalogue-only record is removable through the RPC, without browser table mutations.
        const [empty] =
          await t`insert into products(pharmacy_id,branch_id,name,sku,cost_price,selling_price) values(${business},${owned},${"Empty " + code},${"EMPTY-" + code},0,0) returning id`;
        const emptyResult = await rpc(source.owner_id, "delete_inventory_products", {
          ...del,
          _ids: [empty.id],
          _confirmation: "DELETE",
          _request: randomUUID(),
        });
        assert.equal(emptyResult.deleted, 1);
        checks++;
        // Future FK-backed operational records must be protected even without a hardcoded table list.
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        await t.unsafe(
          "CREATE TABLE afyadawa_private.delete_history_reference(product_id uuid REFERENCES public.products(id))",
        );
        const [historicalProduct] =
          await t`insert into products(pharmacy_id,branch_id,name,sku,cost_price,selling_price)
          values(${business},${owned},${"Historical " + code},${"HISTORY-" + code},0,0) returning id`;
        await t`insert into afyadawa_private.delete_history_reference values(${historicalProduct.id})`;
        const protectedResult = await rpc(source.owner_id, "delete_inventory_products", {
          ...del,
          _ids: [historicalProduct.id],
          _remove_unused_stock: true,
        });
        assert.equal(protectedResult.deleted, 0);
        assert.equal(protectedResult.archived, 1);
        assert.equal(protectedResult.kept, 0);
        assert.equal(protectedResult.reasons.history, 1);
        const historyDelete = {
          ...del,
          _ids: [historicalProduct.id],
          _confirmation: "DELETE",
          _request: randomUUID(),
        };
        const archivedResult = await rpc(source.owner_id, "delete_inventory_products", historyDelete);
        assert.equal(archivedResult.deleted, 0);
        assert.equal(archivedResult.archived, 1);
        assert.equal(
          (await t`select is_active from products where id=${historicalProduct.id}`)[0].is_active,
          false,
        );
        assert.equal(
          Number((await t`select count(*) n from afyadawa_private.delete_history_reference where product_id=${historicalProduct.id}`)[0].n),
          1,
        );
        checks += 6;
        await t.unsafe("DROP TABLE afyadawa_private.delete_history_reference");
        let preview = await rpc(source.owner_id, "delete_inventory_products", del);
        assert.equal(preview.deleted, 0);
        assert.equal(preview.reasons.stock, 1);
        checks += 2;
        preview = await rpc(source.owner_id, "delete_inventory_products", {
          ...del,
          _remove_unused_stock: true,
          _request: randomUUID(),
        });
        assert.equal(preview.deleted, 1, JSON.stringify(preview));
        checks++;
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        assert.equal(
          Number(
            (
              await t`select count(*) n from afyadawa_private.inventory_cleanup_jobs where business_id=${business}`
            )[0].n,
          ),
          2,
        );
        assert.equal(
          Number(
            (
              await t`select sum(quantity) n from inventory_batches where pharmacy_id=${business}`
            )[0].n,
          ),
          5,
        );
        checks += 2;
        assert.equal(
          (
            await rpc(source.owner_id, "delete_inventory_products", {
              ...del,
              _branch: other.id,
              _remove_unused_stock: true,
              _request: randomUUID(),
            })
          ).reasons.other_branch,
          1,
        );
        checks++;
        const outsider =
          sources.find((x) => x.owner_id !== source.owner_id)?.owner_id ?? randomUUID();
        await assert.rejects(() => rpc(outsider, "delete_inventory_products", del));
        checks++;
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        const [assignedRole] =
          await t`insert into pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default)
          values(${business},${"bulk_delete_test_" + code.replaceAll("-", "")},'Bulk Delete Tester','cashier',ARRAY['products.delete','inventory.adjust']::text[],false) returning id`;
        await t`insert into pharmacy_memberships(pharmacy_id,user_id,role,access_role_id,branch_id,branch_ids,is_active,organization_access)
          values(${business},${outsider},'cashier',${assignedRole.id},${branch.id},${[branch.id]},true,false)`;
        const [scopedCatalogueProduct] =
          await t`insert into products(pharmacy_id,branch_id,name,sku,cost_price,selling_price)
          values(${business},${owned},${"Assigned delete " + code},${"ASSIGNED-" + code},0,0) returning id`;
        const scopedCatalogueDelete = {
          ...del,
          _ids: [scopedCatalogueProduct.id],
          _remove_unused_stock: false,
          _confirmation: "DELETE",
          _request: randomUUID(),
        };
        const scopedCatalogueResult = await rpc(
          outsider,
          "delete_inventory_products",
          scopedCatalogueDelete,
        );
        assert.equal(scopedCatalogueResult.deleted, 1);
        assert.deepEqual(
          await rpc(outsider, "delete_inventory_products", scopedCatalogueDelete),
          scopedCatalogueResult,
        );
        await assert.rejects(() =>
          rpc(outsider, "delete_inventory_products", {
            ...scopedCatalogueDelete,
            _branch: other.id,
            _request: randomUUID(),
          }),
        );
        checks += 3;
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        const trigger = "delete_fail_" + code.replaceAll("-", "");
        await t.unsafe(
          `CREATE OR REPLACE FUNCTION pg_temp.fail_delete_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Injected delete failure';END $$`,
        );
        await t.unsafe(
          `CREATE TRIGGER "${trigger}" BEFORE DELETE ON products FOR EACH ROW WHEN(OLD.pharmacy_id='${business}'::uuid) EXECUTE FUNCTION pg_temp.fail_delete_test()`,
        );
        const request = randomUUID(),
          command = {
            ...del,
            _remove_unused_stock: true,
            _confirmation: "DELETE",
            _request: request,
          };
        await assert.rejects(
          () => rpc(source.owner_id, "delete_inventory_products", command),
          /Injected delete failure/,
        );
        checks++;
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        assert.equal(
          Number(
            (await t`select count(*) n from stock_movements where pharmacy_id=${business}`)[0].n,
          ),
          1,
        );
        assert.equal(
          Number(
            (await t`select count(*) n from inventory_batches where pharmacy_id=${business}`)[0].n,
          ),
          1,
        );
        assert.equal(
          Number(
            (
              await t`select removed_rows n from afyadawa_private.enterprise_imports where id=${receipt.id}`
            )[0].n,
          ),
          0,
        );
        checks += 3;
        await t.unsafe(`DROP TRIGGER "${trigger}" ON products`);
        const removed = await rpc(source.owner_id, "delete_inventory_products", command);
        assert.equal(removed.deleted, 1);
        assert.equal(removed.archived, 0);
        assert.equal(removed.kept, 0);
        checks += 2;
        assert.deepEqual(await rpc(source.owner_id, "delete_inventory_products", command), removed);
        checks++;
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        assert.equal(
          Number((await t`select count(*) n from products where pharmacy_id=${business}`)[0].n),
          1,
        );
        assert.equal(
          (await t`select is_active from products where id=${historicalProduct.id}`)[0].is_active,
          false,
        );
        assert.equal(
          Number(
            (await t`select count(*) n from stock_movements where pharmacy_id=${business}`)[0].n,
          ),
          0,
        );
        assert.equal(
          Number(
            (
              await t`select removed_rows n from afyadawa_private.enterprise_imports where id=${receipt.id}`
            )[0].n,
          ),
          1,
        );
        const [job] =
          await t`select snapshot from afyadawa_private.inventory_cleanup_jobs where id=${removed.job}`;
        assert.equal(job.snapshot.products.length, 1);
        assert.equal(job.snapshot.batches.length, 1);
        assert.equal(job.snapshot.movements.length, 1);
        checks += 7;
        await save();
        checks++;
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        [product] = await t`select id from products where pharmacy_id=${business} and source_catalogue_code=${code}`;
        await t`update inventory_batches set quantity=4 where pharmacy_id=${business}`;
        const kept = await rpc(source.owner_id, "delete_inventory_products", {
          ...del,
          _ids: [product.id],
          _remove_unused_stock: true,
          _confirmation: "DELETE",
          _request: randomUUID(),
        });
        assert.equal(kept.deleted, 0);
        assert.equal(kept.reasons.history, 1);
        checks += 2;
        const assignedCode = randomUUID();
        const assignedImport = {
          ...args,
          _rows: [
            {
              ...args._rows[0],
              Code: assignedCode,
              "Product Name": "Assigned stock delete " + assignedCode,
            },
          ],
        };
        const assignedPreview = await rpc(
          source.owner_id,
          "enterprise_import_preview",
          assignedImport,
        );
        assert.equal(assignedPreview.valid, true);
        await rpc(source.owner_id, "enterprise_commit_import", {
          ...assignedImport,
          _revision: assignedPreview.revision,
          _request: randomUUID(),
        });
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        const [assignedStockProduct] =
          await t`select id from products where pharmacy_id=${business} and source_catalogue_code=${assignedCode}`;
        const assignedStockDelete = {
          ...del,
          _ids: [assignedStockProduct.id],
          _remove_unused_stock: true,
          _confirmation: "DELETE",
          _request: randomUUID(),
        };
        const assignedStockResult = await rpc(
          outsider,
          "delete_inventory_products",
          assignedStockDelete,
        );
        assert.equal(assignedStockResult.deleted, 1);
        assert.deepEqual(
          await rpc(outsider, "delete_inventory_products", assignedStockDelete),
          assignedStockResult,
        );
        checks += 4;
        console.log("PASS inventory deletion " + source.business_type);
      }
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  console.log(
    "PASS " +
      checks +
      " deletion checks; isolated fixtures rolled back. No production data deleted.",
  );
} finally {
  await db.end({ timeout: 2 });
}
