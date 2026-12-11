import postgres from "postgres";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Configuration checks only. Never uploads, previews or commits an import.
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, "1");
assert.ok(
  target &&
    ![process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DATABASE_URL].includes(target),
);
const db = postgres(target, { max: 1, prepare: false, onnotice() {} });
const rollback = Error("Verified rollback");
let checks = 0;
try {
  assert.equal(
    (await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]
      .runtime_environment,
    "development",
  );
  try {
    await db.begin(async (tx) => {
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      const [admin] = await tx`select user_id from user_roles where role='super_admin' limit 1`;
      const businesses =
        await tx`select distinct on(business_type) id,owner_id,business_type from pharmacies where owner_id is not null and pharmacy_is_current(id) order by business_type,created_at`;
      assert.equal(businesses.length, 2);
      const claim = async (user) =>
        tx`select set_config('request.jwt.claim.sub',${user},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
      for (const business of businesses) {
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        let revision =
          (
            await tx`select revision from afyadawa_private.enterprise_configurations where business_id=${business.id}`
          )[0]?.revision ?? 0;
        const other = businesses.find((b) => b.id !== business.id);
        const [before] =
          await tx`select to_jsonb(e) value from afyadawa_private.enterprise_configurations e where business_id=${other.id}`;
        await claim(business.owner_id);
        await assert.rejects(
          tx.savepoint(
            () => tx`select admin_save_enterprise(${business.id},${revision},'{}',${randomUUID()})`,
          ),
        );
        checks++;
        await claim(admin.user_id);
        const base = {
          active: false,
          features: [],
          ends_at: null,
          price_tzs: null,
          max_branches: null,
          max_employees: null,
          ai_monthly_tokens: null,
          note: "Retained",
          code_mode: "sku",
          retail_markup: 12.5,
          wholesale_markup: 5,
          allow_price_override: false,
        };
        const save = async (config) => {
          const request = randomUUID();
          const payload = { ...base, ...config };
          const [result] =
            await tx`select admin_save_enterprise(${business.id},${revision},${tx.json(payload)},${request}) value`;
          assert.deepEqual(
            (
              await tx`select admin_save_enterprise(${business.id},${revision},${tx.json(payload)},${request}) value`
            )[0].value,
            result.value,
          );
          checks++;
          await assert.rejects(
            tx.savepoint(
              () =>
                tx`select admin_save_enterprise(${business.id},${revision},${tx.json(payload)},${randomUUID()})`,
            ),
          );
          checks++;
          revision = result.value.revision;
          return result.value;
        };
        const assigned = await save({ features: ["custom_imports"] });
        assert.equal(assigned.active, true);
        checks++;
        assert.equal(assigned.code_mode, "sku");
        assert.equal(assigned.allow_price_override, false);
        assert.equal(assigned.note, "Retained");
        checks++;
        assert.equal((await save({ price_tzs: 0 })).active, true);
        checks++;
        assert.equal((await save({ ai_monthly_tokens: 0 })).active, true);
        checks++;
        await save({ features: ["custom_imports"], ends_at: "2000-01-01T00:00:00Z" });
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        assert.equal(
          (await tx`select afyadawa_private.enterprise_active(${business.id}) value`)[0].value,
          false,
        );
        checks++;
        assert.equal((await save({ active: true })).active, false);
        checks++;
        if (business.business_type === "pharmacy") {
          await assert.rejects(
            tx.savepoint(
              () =>
                tx`select admin_save_enterprise(${business.id},${revision},${tx.json({ ...base, features: ["forecasting"] })},${randomUUID()})`,
            ),
          );
          checks++;
        }
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        assert.deepEqual(
          (
            await tx`select to_jsonb(e) value from afyadawa_private.enterprise_configurations e where business_id=${other.id}`
          )[0],
          before,
        );
        checks++;
      }
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
  console.log(
    `PASS ${checks} agreement checks (pharmacy/supplier, admin permissions, retries, revisions, expiry, zero overrides and tenant isolation); all changes rolled back. No import executed.`,
  );
} finally {
  await db.end({ timeout: 2 });
}
