import assert from "node:assert/strict";
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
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
const url = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, "1");
assert.ok(
  url && ![process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DATABASE_URL].includes(url),
);
const db = postgres(url, { max: 1, prepare: false, onnotice() {} }),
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
            { id: user, email: "", method: "password", version: "business-type-test" },
            { kind: "rpc", name, args, requestId: randomUUID() },
          )
        ).data;
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      const [admin] = await t`select user_id from user_roles where role='super_admin' limit 1`;
      const [owner] =
        await t`select p.owner_id from pharmacies p join auth.users u on u.id=p.owner_id where p.business_type='pharmacy' and u.email_confirmed_at is not null and not exists(select 1 from user_roles r where r.user_id=p.owner_id and r.role='super_admin') limit 1`;
      const [staff] =
        await t`select id from auth.users where email_confirmed_at is not null and id<>${owner.owner_id} and not exists(select 1 from user_roles r where r.user_id=auth.users.id and r.role='super_admin') limit 1`;
      const [plan] = await t`select id from subscription_plans where slug='enterprise'`;
      await t`select set_config('request.jwt.claim.sub',${admin.user_id},true)`;
      const business = randomUUID();
      await t`insert into pharmacies(id,name,owner_id,business_type,status,plan_id,subscription_ends_at,settings) values(${business},'Rollback business type',${owner.owner_id},'pharmacy','active',${plan.id},'2035-01-01','{"business_category":"Cosmetics","custom_setting":"preserved","account_type":"pharmacy"}')`;
      const [branch] =
        await t`insert into branches(pharmacy_id,name,code,is_main,is_active) values(${business},'Main','001',true,true) returning id`;
      await t`insert into pharmacy_memberships(pharmacy_id,user_id,role,branch_ids,is_active,organization_access) values(${business},${staff.id},'manager',${[branch.id]},true,false)`;
      await t`select set_config('afyadawa.source_catalogue_import',${business},true)`;
      const [product] =
        await t`insert into products(pharmacy_id,name,sku,unit_of_measurement,cost_price,selling_price)values(${business},'Preserved stock',${business},'piece',100,150) returning id`;
      await t`insert into inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date)values(${business},${branch.id},${product.id},'PRESERVE',5,100,'2028-11-12')`;
      const tables = [
        "branches",
        "products",
        "inventory_batches",
        "stock_movements",
        "sales",
        "sale_items",
        "pharmacy_memberships",
        "pharmacy_access_roles",
      ];
      async function snapshot() {
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        const results = [];
        for (const table of tables)
          results.push(
            ...(await t.unsafe(
              `select '${table}' name, count(*)::int rows,md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by md5(to_jsonb(r)::text)),'')) digest from public."${table}" r`,
            )),
          );
        return results;
      }
      const before = await snapshot();
      const beforeOwner = await rpc(owner.owner_id, "my_dashboard_roles", {});
      const beforeStaff = await rpc(staff.id, "my_dashboard_roles", {});
      const args = {
        _business: business,
        _expected_type: "pharmacy",
        _type: "supplier",
        _request: randomUUID(),
      };
      await assert.rejects(
        () => rpc(owner.owner_id, "admin_change_business_type", args),
        /administrator/,
      );
      checks++;
      await assert.rejects(
        () => rpc(staff.id, "admin_change_business_type", args),
        /administrator/,
      );
      checks++;
      await assert.rejects(
        () => rpc(admin.user_id, "admin_change_business_type", { ...args, _type: "other" }),
        /Choose/,
      );
      checks++;
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      const rolesBeforeFailure =
        await t`select role from user_roles where user_id=${owner.owner_id} order by role`;
      await t.unsafe(
        `CREATE FUNCTION pg_temp.fail_type_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Injected type audit failure';END $$`,
      );
      const trigger = "type_fail_" + business.replaceAll("-", "");
      await t.unsafe(
        `CREATE TRIGGER "${trigger}" BEFORE INSERT ON audit_logs FOR EACH ROW WHEN(NEW.pharmacy_id='${business}'::uuid AND NEW.action='business_type_changed') EXECUTE FUNCTION pg_temp.fail_type_audit()`,
      );
      await assert.rejects(
        () => rpc(admin.user_id, "admin_change_business_type", args),
        /Injected type audit failure/,
      );
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      assert.equal(
        (await t`select business_type from pharmacies where id=${business}`)[0].business_type,
        "pharmacy",
      );
      assert.deepEqual(
        await t`select role from user_roles where user_id=${owner.owner_id} order by role`,
        rolesBeforeFailure,
      );
      assert.deepEqual(await snapshot(), before);
      await t.unsafe(`DROP TRIGGER "${trigger}" ON audit_logs`);
      checks += 4;
      const result = await rpc(admin.user_id, "admin_change_business_type", args);
      assert.equal(result.business_type, "supplier");
      assert.equal(result.changed, true);
      checks += 2;
      assert.deepEqual(await rpc(admin.user_id, "admin_change_business_type", args), result);
      checks++;
      await assert.rejects(
        () => rpc(admin.user_id, "admin_change_business_type", { ...args, _type: "pharmacy" }),
        /Request key/,
      );
      checks++;
      await assert.rejects(
        () => rpc(admin.user_id, "admin_change_business_type", { ...args, _request: randomUUID() }),
        /since you opened/,
      );
      checks++;
      assert.notDeepEqual(await rpc(owner.owner_id, "my_dashboard_roles", {}), beforeOwner);
      assert.notDeepEqual(await rpc(staff.id, "my_dashboard_roles", {}), beforeStaff);
      checks += 2;
      assert.deepEqual(await snapshot(), before);
      checks++;
      let [p] =
        await t`select business_type,settings,owner_id,plan_id,subscription_ends_at from pharmacies where id=${business}`;
      assert.equal(p.settings.business_category, "Cosmetics");
      assert.equal(p.settings.custom_setting, "preserved");
      assert.equal(p.settings.account_type, "supplier");
      assert.equal(p.owner_id, owner.owner_id);
      assert.equal(p.plan_id, plan.id);
      checks += 5;
      assert.equal(
        (
          await t`select count(*)::int n from user_roles where user_id=${owner.owner_id} and role='supplier'`
        )[0].n,
        1,
      );
      checks++;
      assert.equal(
        (
          await t`select count(*)::int n from user_roles where user_id=${owner.owner_id} and role='pharmacy_owner'`
        )[0].n,
        1,
        "Other owned pharmacies retain their provider role",
      );
      checks++;
      const back = await rpc(admin.user_id, "admin_change_business_type", {
        _business: business,
        _expected_type: "supplier",
        _type: "pharmacy",
        _request: randomUUID(),
      });
      assert.equal(back.business_type, "pharmacy");
      assert.deepEqual(await snapshot(), before);
      checks += 2;
      await t`select set_config('request.jwt.claim.sub',${owner.owner_id},true),set_config('afyadawa.rpc_definer','off',true)`;
      await assert.rejects(
        () =>
          t.savepoint(
            (tx) => tx`update pharmacies set business_type='supplier' where id=${business}`,
          ),
        /administrator/,
      );
      checks++;
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      assert.equal(
        (
          await t`select count(*)::int n from audit_logs where pharmacy_id=${business} and action='business_type_changed'`
        )[0].n,
        2,
      );
      checks++;
      const pending = randomUUID();
      await t`select set_config('request.jwt.claim.sub',${admin.user_id},true)`;
      await t`insert into pharmacies(id,name,owner_id,business_type,status,plan_id) values(${pending},'Rollback pending type',${owner.owner_id},'pharmacy','pending',${plan.id})`;
      const rolesBefore =
        await t`select role from user_roles where user_id=${owner.owner_id} order by role`;
      await rpc(admin.user_id, "admin_change_business_type", {
        _business: pending,
        _expected_type: "pharmacy",
        _type: "supplier",
        _request: randomUUID(),
      });
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      assert.deepEqual(
        await t`select role from user_roles where user_id=${owner.owner_id} order by role`,
        rolesBefore,
        "Pending registrations do not grant provider roles",
      );
      assert.equal(
        (await t`select status from pharmacies where id=${pending}`)[0].status,
        "pending",
      );
      checks += 2;
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  console.log(
    "PASS " + checks + " business type checks; fixtures rolled back. No live business changed.",
  );
} finally {
  await db.end({ timeout: 2 });
}
