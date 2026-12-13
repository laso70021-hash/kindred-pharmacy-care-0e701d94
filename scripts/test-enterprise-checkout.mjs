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
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, "1");
const url = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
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
            { id: user, email: "", method: "password", version: "enterprise-checkout-test" },
            { kind: "rpc", name, args, requestId: randomUUID() },
          )
        ).data;
      const denied = async (fn, pattern) => {
        await assert.rejects(fn, pattern);
        checks++;
      };
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      const [admin] = await t`select user_id from user_roles where role='super_admin' limit 1`;
      const owners =
        await t`select distinct p.owner_id id from pharmacies p join auth.users u on u.id=p.owner_id where u.email_confirmed_at is not null and not exists(select 1 from user_roles r where r.user_id=p.owner_id and r.role='super_admin') limit 2`;
      assert.ok(owners.length === 2);
      const owner = owners[0].id,
        other = owners[1].id;
      const [plan] = await t`select id from subscription_plans where slug='enterprise'`;
      const business = randomUUID(),
        foreign = randomUUID();
      await t`select set_config('request.jwt.claim.sub',${admin.user_id},true)`;
      for (const [id, user] of [
        [business, owner],
        [foreign, other],
      ])
        await t`insert into pharmacies(id,name,owner_id,business_type,status,plan_id,subscription_ends_at) values(${id},'Rollback Enterprise checkout',${user},'pharmacy','trial',${plan.id},now()-interval '1 day')`;
      const quote = (user = owner, slug = "enterprise", months = 12) =>
        rpc(user, "subscription_checkout_quote", {
          _pharmacy: business,
          _plan_slug: slug,
          _months: months,
        });
      const submit = (amount, months = 12) =>
        rpc(owner, "submit_subscription_checkout", {
          _pharmacy: business,
          _plan_slug: "enterprise",
          _months: months,
          _method: "mpesa",
          _reference: "ROLLBACK-ONLY",
          _receipt_path: "",
          _expected_amount: amount,
        });
      const review = (id, decision = "confirm", user = admin.user_id) =>
        rpc(user, "review_subscription_payment", {
          _payment_id: id,
          _decision: decision,
          _note: "Rollback only",
        });
      const config = async (patch) => {
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        await t`insert into afyadawa_private.enterprise_configurations(business_id,active,price_tzs,billing_period,ends_at,updated_by) values(${business},true,725000,'custom','2030-11-12',${admin.user_id}) on conflict(business_id) do update set revision=enterprise_configurations.revision+1`;
        for (const [k, v] of Object.entries(patch))
          await t.unsafe(
            "update afyadawa_private.enterprise_configurations set " +
              k +
              "=$1 where business_id=$2",
            [v, business],
          );
      };
      let q = await quote();
      assert.equal(q.requires_quote, true);
      assert.equal(q.amount, 0);
      checks += 2;
      await denied(() => submit(0), /Contact Admin/);
      await denied(() => quote(other), /owner required|denied/i);
      await config({ price_tzs: 725000 });
      q = await quote();
      assert.equal(q.amount, 725000);
      assert.equal(q.discount, 0);
      assert.equal(q.billing_period, "custom");
      assert.equal(q.service_ends_at.slice(0, 10), "2030-11-12");
      checks += 4;
      await denied(() => submit(1), /Price changed/);
      const payment = await submit(q.amount);
      const [proof] =
        await t`select status,checkout_details,period_months from subscription_payments where id=${payment}`;
      assert.equal(proof.status, "pending");
      assert.equal(proof.checkout_details.agreement_revision, q.agreement_revision);
      checks += 2;
      assert.equal(
        (await t`select status from pharmacies where id=${business}`)[0].status,
        "trial",
      );
      checks++;
      await denied(() => submit(q.amount), /already awaiting review/);
      await denied(() => review(payment, "confirm", owner), /Administrator|denied/i);
      await executeCloudQuery(
        nested,
        { id: owner, email: "", method: "password", version: "test" },
        {
          kind: "table",
          table: "subscription_payments",
          operation: "UPDATE",
          values: { checkout_details: { custom_pricing: false } },
          filters: [{ column: "id", op: "eq", value: payment }],
          requestId: randomUUID(),
        },
      );
      assert.equal(
        (await t`select checkout_details from subscription_payments where id=${payment}`)[0]
          .checkout_details.custom_pricing,
        true,
      );
      checks++;
      await review(payment);
      const [confirmed] =
        await t`select status,subscription_ends_at,plan_id from pharmacies where id=${business}`;
      assert.equal(confirmed.status, "active");
      assert.equal(confirmed.subscription_ends_at.toISOString().slice(0, 10), "2030-11-12");
      assert.equal(confirmed.plan_id, plan.id);
      checks += 3;
      await review(payment);
      assert.equal(
        (
          await t`select subscription_ends_at from pharmacies where id=${business}`
        )[0].subscription_ends_at.getTime(),
        confirmed.subscription_ends_at.getTime(),
      );
      checks++;
      await config({ price_tzs: 120000, billing_period: "monthly", ends_at: null });
      q = await quote(owner, "enterprise", 60);
      assert.equal(q.amount, 120000);
      assert.equal(q.months, 1);
      checks += 2;
      const monthly = await submit(q.amount, 60);
      assert.equal(
        (await t`select period_months from subscription_payments where id=${monthly}`)[0]
          .period_months,
        1,
      );
      checks++;
      await config({ price_tzs: 130000 });
      await denied(() => review(monthly), /agreement changed/i);
      assert.equal(
        (await t`select status from subscription_payments where id=${monthly}`)[0].status,
        "pending",
      );
      checks++;
      await review(monthly, "reject");
      await config({ price_tzs: 1200000, billing_period: "annual" });
      q = await quote();
      assert.equal(q.months, 12);
      assert.equal(q.amount, 1200000);
      checks += 2;
      await config({ price_tzs: 0 });
      assert.equal((await quote()).requires_quote, true);
      checks++;
      await denied(() => submit(0), /no payment due/i);
      await config({ price_tzs: 725000, billing_period: "custom", ends_at: null });
      assert.equal((await quote()).requires_quote, true);
      checks++;
      await denied(() => submit(725000), /service end date/i);
      await config({ ends_at: "2020-01-01" });
      await denied(() => submit(725000), /term has ended/i);
      const standard = await quote(owner, "starter", 12);
      assert.ok(standard.amount > 0);
      assert.equal(standard.custom_pricing, undefined);
      checks += 2;
      const [preserved] =
        await t`select count(*)::int n from subscription_payments where pharmacy_id=${foreign}`;
      assert.equal(preserved.n, 0);
      checks++;
      console.log(
        JSON.stringify({
          passed: checks,
          serverPriced: true,
          customDateHonoured: true,
          adminReviewRequired: true,
          allFixturesRolledBack: true,
        }),
      );
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
} catch (e) {
  console.error({ code: e.code, message: e.message, where: e.where, stack: e.stack });
  process.exitCode = 1;
} finally {
  await db.end({ timeout: 2 });
}
