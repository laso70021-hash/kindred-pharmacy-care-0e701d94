import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import postgres from "postgres";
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
    await db.begin(async (tx) => {
      const nested = new Proxy(tx, {
        get(t, k) {
          return k === "begin" ? (fn) => tx.savepoint(fn) : Reflect.get(t, k);
        },
      });
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      const [admin] = await tx`select user_id from user_roles where role='super_admin' limit 1`;
      const [plan] = await tx`select id from subscription_plans where slug='enterprise'`;
      const sources =
        await tx`select distinct on(business_type) id,owner_id,business_type from pharmacies p where owner_id is not null and not exists(select 1 from user_roles r where r.user_id=p.owner_id and r.role='super_admin') order by business_type,created_at`;
      const rpc = async (who, name, args, request = randomUUID()) =>
        (
          await executeCloudQuery(
            nested,
            { id: who, email: "", version: "autocatalogue-test", method: "password" },
            { kind: "rpc", name, args, requestId: request },
          )
        ).data;
      for (const source of sources) {
        await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${admin.user_id},true)`;
        const business = randomUUID(),
          prefix = randomUUID();
        await tx`insert into pharmacies(id,name,owner_id,business_type,status,plan_id,subscription_ends_at) values(${business},'Rollback stock catalogue',${source.owner_id},${source.business_type},'active',${plan.id},'2035-01-01')`;
        const [branch] =
          await tx`insert into branches(pharmacy_id,name,code,is_main,is_active) values(${business},'Main','001',true,true) returning id`;
        const [other] =
          await tx`insert into branches(pharmacy_id,name,code,is_main,is_active) values(${business},'Other','002',false,true) returning id`;
        const rows = [
          {
            Code: prefix,
            "Product Name": "Catalogue " + prefix,
            "Buy Price": "100",
            "Sell Price": "150",
            Quantity: "7",
          },
        ];
        const defaults = { batch_number: "AUTO-" + prefix, expiry_date: "2028-11-12" };
        const args = {
          _business: business,
          _branch: branch.id,
          _kind: "stock",
          _rows: rows,
          _defaults: defaults,
          _feature: "custom_imports",
        };
        const preview = await rpc(source.owner_id, "enterprise_import_preview", args);
        assert.equal(preview.valid, true, JSON.stringify(preview));
        assert.equal(preview.rows[0].create_product, true);
        checks += 2;
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        assert.equal(
          Number((await tx`select count(*) n from products where pharmacy_id=${business}`)[0].n),
          0,
        );
        checks++;
        const duplicate = await rpc(source.owner_id, "enterprise_import_preview", {
          ...args,
          _rows: [...rows, ...rows],
        });
        assert.equal(duplicate.valid, false);
        checks++;
        const conflict = await rpc(source.owner_id, "enterprise_import_preview", {
          ...args,
          _rows: [...rows, { ...rows[0], "Product Name": "Different " + prefix }],
        });
        assert.equal(conflict.valid, false);
        checks++;
        const bad = await rpc(source.owner_id, "enterprise_import_preview", {
          ...args,
          _rows: [
            ...rows,
            {
              ...rows[0],
              Code: "bad" + prefix,
              "Product Name": "Invalid " + prefix,
              Quantity: "-1",
            },
          ],
        });
        assert.equal(bad.valid, false);
        checks++;
        await assert.rejects(() =>
          rpc(source.owner_id, "enterprise_commit_import", {
            ...args,
            _rows: [
              ...rows,
              {
                ...rows[0],
                Code: "bad" + prefix,
                "Product Name": "Invalid " + prefix,
                Quantity: "-1",
              },
            ],
            _revision: preview.revision,
            _request: randomUUID(),
          }),
        );
        checks++;
        const caseRows = [
          { ...rows[0], "Batch No": "CaseBatch" },
          { ...rows[0], "Batch No": "casebatch" },
        ];
        await assert.rejects(() =>
          rpc(source.owner_id, "enterprise_commit_import", {
            ...args,
            _rows: caseRows,
            _revision: preview.revision,
            _request: randomUUID(),
          }),
        );
        checks++;
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        await tx.unsafe(
          `CREATE OR REPLACE FUNCTION pg_temp.fail_stock_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.batch_number='ROLLBACK-AUTO-CATALOGUE' THEN RAISE EXCEPTION 'Injected batch failure'; END IF; RETURN NEW; END $$`,
        );
        const trigger = "auto_stock_" + prefix.replaceAll("-", "");
        await tx.unsafe(
          `CREATE TRIGGER "${trigger}" BEFORE INSERT ON inventory_batches FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_stock_test()`,
        );
        const failingRows = [
          ...rows,
          {
            ...rows[0],
            Code: "late" + prefix,
            "Product Name": "Late failure " + prefix,
            "Batch No": "ROLLBACK-AUTO-CATALOGUE",
          },
        ];
        assert.equal(
          (await rpc(source.owner_id, "enterprise_import_preview", { ...args, _rows: failingRows }))
            .valid,
          true,
        );
        await assert.rejects(
          () =>
            rpc(source.owner_id, "enterprise_commit_import", {
              ...args,
              _rows: failingRows,
              _revision: preview.revision,
              _request: randomUUID(),
            }),
          /Injected batch failure/,
        );
        checks += 2;
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        await tx.unsafe(`DROP TRIGGER "${trigger}" ON inventory_batches`);
        assert.equal(
          Number((await tx`select count(*) n from products where pharmacy_id=${business}`)[0].n),
          0,
        );
        assert.equal(
          Number(
            (await tx`select count(*) n from inventory_batches where pharmacy_id=${business}`)[0].n,
          ),
          0,
        );
        checks += 2;
        const request = randomUUID();
        const committed = await rpc(source.owner_id, "enterprise_commit_import", {
          ...args,
          _revision: preview.revision,
          _request: request,
        });
        assert.equal(committed.saved, 1);
        checks++;
        assert.deepEqual(
          await rpc(source.owner_id, "enterprise_commit_import", {
            ...args,
            _revision: preview.revision,
            _request: request,
          }),
          committed,
        );
        checks++;
        await assert.rejects(() =>
          rpc(source.owner_id, "enterprise_commit_import", {
            ...args,
            _revision: preview.revision,
            _request: randomUUID(),
          }),
        );
        checks++;
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        assert.equal(
          Number((await tx`select count(*) n from products where pharmacy_id=${business}`)[0].n),
          1,
        );
        assert.equal(
          Number(
            (
              await tx`select sum(quantity) n from inventory_batches where pharmacy_id=${business}`
            )[0].n,
          ),
          7,
        );
        checks += 2;
        assert.equal(
          (await rpc(source.owner_id, "enterprise_import_preview", { ...args, _branch: other.id }))
            .valid,
          false,
        );
        checks++;
        assert.equal(
          (
            await rpc(source.owner_id, "enterprise_import_preview", {
              ...args,
              _branch: other.id,
              _rows: [{ ...rows[0], Code: "other" + prefix }],
            })
          ).valid,
          false,
        );
        checks++;
        assert.equal(
          (
            await rpc(source.owner_id, "enterprise_import_preview", {
              ...args,
              _rows: [{ ...rows[0], "Product Name": "Mismatch " + prefix }],
            })
          ).valid,
          false,
        );
        checks++;
        await assert.rejects(() =>
          rpc(
            sources.find((x) => x.owner_id !== source.owner_id)?.owner_id ?? randomUUID(),
            "enterprise_import_preview",
            args,
          ),
        );
        checks++;
        const variants = [
          {
            Code: "distinct-a-" + prefix,
            "Product Name": "Distinct medicine " + prefix,
            "Buy Price": "8100",
            "Sell Price": "10600",
            Quantity: "38",
          },
          {
            Code: "distinct-b-" + prefix,
            "Product Name": "Distinct medicine  " + prefix,
            "Buy Price": "5600",
            "Sell Price": "7300",
            Quantity: "36",
          },
        ];
        const distinctArgs = {
          ...args,
          _rows: variants,
          _defaults: { ...defaults, keep_distinct_codes: "true" },
        };
        assert.equal(
          (await rpc(source.owner_id, "enterprise_import_preview", { ...args, _rows: variants }))
            .valid,
          false,
        );
        const distinctPreview = await rpc(
          source.owner_id,
          "enterprise_import_preview",
          distinctArgs,
        );
        assert.equal(distinctPreview.valid, true, JSON.stringify(distinctPreview));
        const distinctReceipt = await rpc(source.owner_id, "enterprise_commit_import", {
          ...distinctArgs,
          _revision: distinctPreview.revision,
          _request: randomUUID(),
        });
        assert.equal(distinctReceipt.saved, 2);
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        const kept =
          await tx`select p.source_catalogue_code,p.selling_price,b.quantity from products p join inventory_batches b on b.product_id=p.id where p.pharmacy_id=${business} and p.source_catalogue_code in (${variants[0].Code},${variants[1].Code}) order by p.source_catalogue_code`;
        assert.equal(kept.length, 2);
        assert.deepEqual(
          kept.map((p) => [Number(p.selling_price), Number(p.quantity)]),
          [
            [10600, 38],
            [7300, 36],
          ],
        );
        checks += 5;
        console.log("PASS stock catalogue " + source.business_type);
        if (process.argv.includes("--large") && source.business_type === "pharmacy") {
          const largeRows = Array.from({ length: 3317 }, (_, i) => ({
            Code: prefix + "-" + i,
            "Product Name": "New bulk " + prefix + " " + i,
            "Buy Price": "100",
            "Sell Price": "150",
            Quantity: "1",
          }));
          const started = Date.now();
          const largeArgs = { ...args, _rows: largeRows };
          const checked = await rpc(source.owner_id, "enterprise_import_preview", largeArgs);
          assert.equal(checked.valid, true);
          assert.equal(checked.rows.filter((r) => r.create_product).length, 3317);
          const validated = Date.now();
          const receipt = await rpc(source.owner_id, "enterprise_commit_import", {
            ...largeArgs,
            _revision: checked.revision,
            _request: randomUUID(),
          });
          assert.equal(receipt.saved, 3317);
          await tx`select set_config('afyadawa.rpc_definer','on',true)`;
          assert.equal(
            Number((await tx`select count(*) n from products where pharmacy_id=${business}`)[0].n),
            3320,
          );
          assert.equal(
            Number(
              (
                await tx`select sum(quantity) n from inventory_batches where pharmacy_id=${business}`
              )[0].n,
            ),
            3398,
          );
          checks += 5;
          console.log(
            JSON.stringify({
              largeStock: 3317,
              previewMs: validated - started,
              commitMs: Date.now() - validated,
            }),
          );
        }
      }
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  console.log(
    "PASS " +
      checks +
      " auto-catalogue checks; isolated fixtures rolled back. No production import executed.",
  );
} finally {
  await db.end({ timeout: 2 });
}
