import postgres from "postgres";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, "1");
assert.ok(
  target &&
    ![process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DATABASE_URL].includes(target),
);
const db = postgres(target, { max: 1, prepare: false, onnotice() {} }),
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
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      const [elite] = await t`select id from subscription_plans where slug='enterprise'`;
      const [standard] = await t`select id from subscription_plans where slug='starter'`;
      assert.ok(elite && standard);
      const businesses =
        await t`select distinct on(business_type) id,owner_id,business_type from pharmacies where owner_id is not null and pharmacy_is_current(id) order by business_type,created_at`;
      const [admin] = await t`select user_id from user_roles where role='super_admin' limit 1`;
      const claim = async (id) =>
        t`select set_config('request.jwt.claim.sub',${id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
      for (const b of businesses) {
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        await claim(admin.user_id);
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        await t`update pharmacies set plan_id=${elite.id} where id=${b.id}`;
        const revision =
          (
            await t`select revision from afyadawa_private.enterprise_configurations where business_id=${b.id}`
          )[0]?.revision ?? 0;
        await claim(admin.user_id);
        const payload = {
          active: false,
          features: [],
          ends_at: null,
          price_tzs: null,
          max_branches: null,
          max_employees: null,
          ai_monthly_tokens: null,
        };
        let cfg = (
          await t`select admin_save_enterprise(${b.id},${revision},${t.json(payload)},${randomUUID()}) cfg`
        )[0].cfg;
        await claim(b.owner_id);
        const included = (await t`select enterprise_configuration(${b.id}) cfg`)[0].cfg;
        assert.equal(included.active, true);
        assert.deepEqual(included.features, ["custom_imports", "custom_pricing"]);
        assert.equal(included.revision, cfg.revision);
        assert.equal(included.code_mode, "external");
        checks += 4;
        assert.equal(included.note, undefined);
        checks++;
        const [branch] =
          await t`select id from branches where pharmacy_id=${b.id} and is_active limit 1`;
        const preview = (
          await t`select enterprise_import_preview(${b.id},${branch.id},'products',${t.json([{ "Product Name": "Elite preview " + randomUUID(), Barcode: "", Category: "", "Min Stock": "0", Type: "Stockable" }])},'{}','custom_imports') preview`
        )[0].preview;
        assert.equal(preview.valid, true, JSON.stringify(preview));
        checks++;
        await assert.rejects(
          t.savepoint(
            () => t`select enterprise_configuration(${businesses.find((x) => x.id !== b.id).id})`,
          ),
        );
        checks++;
        await claim(admin.user_id);
        cfg = (
          await t`select admin_save_enterprise(${b.id},${cfg.revision},${t.json({ ...payload, features: ["import_ai"], retail_markup: 12.5, code_mode: "sku", ends_at: "2099-01-01" })},${randomUUID()}) cfg`
        )[0].cfg;
        await claim(b.owner_id);
        const custom = (await t`select enterprise_configuration(${b.id}) cfg`)[0].cfg;
        assert.deepEqual(custom.features, ["custom_imports", "custom_pricing", "import_ai"]);
        assert.equal(Number(custom.retail_markup), 12.5);
        assert.equal(custom.code_mode, "sku");
        checks += 3;
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        await claim(admin.user_id);
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        await t`update pharmacies set plan_id=${standard.id} where id=${b.id}`;
        await claim(b.owner_id);
        assert.deepEqual((await t`select enterprise_configuration(${b.id}) cfg`)[0].cfg.features, [
          "import_ai",
        ]);
        checks++;
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        await claim(admin.user_id);
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        await t`update pharmacies set plan_id=${elite.id},subscription_ends_at='2000-01-01',status='active' where id=${b.id}`;
        await claim(b.owner_id);
        await assert.rejects(
          t.savepoint(
            () =>
              t`select enterprise_import_preview(${b.id},${branch.id},'products','[]','{}','custom_imports')`,
          ),
          /subscription must be current/,
        );
        checks++;
      }
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  console.log(
    "PASS " +
      checks +
      " plan-included service checks for pharmacy/supplier; rollback complete, no import committed.",
  );
} finally {
  await db.end({ timeout: 2 });
}
