import postgres from "postgres";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (
        error.code === "ERR_MODULE_NOT_FOUND" &&
        specifier.startsWith(".") &&
        !specifier.endsWith(".ts")
      )
        return next(specifier + ".ts", context);
      throw error;
    }
  },
});
const { nativeAccounts } = await import("../src/lib/native-accounts.server.ts");
const { createPrimarySessions } = await import("../src/lib/primary-session.server.ts");
const { businessDomains } = await import("../src/lib/business-domain.server.ts");
const { businessSubdomainBase } = await import("../src/lib/business-domain.ts");
const production = process.argv.includes("--production-rollback");
const url = production
  ? process.env.CLOUDHIKE_DIRECT_URL
  : process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if (production) {
  const { parseEnv } = await import("node:util");
  const { readFile } = await import("node:fs/promises");
  const source = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
  assert.ok([source.DATABASE_URL, source.DIRECT_URL].includes(url));
} else {
  assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, "1");
  assert.notEqual(url, process.env.CLOUDHIKE_DATABASE_URL);
}
const db = postgres(url, { max: 1, prepare: false, onnotice() {} });
let checks = 0;
const ok = (value, label) => {
  assert.ok(value, label);
  checks++;
};
try {
  assert.equal(
    (await db`select current_database() name`)[0].name,
    production ? "p_512efc20c56c" : "p_d9be6e059372",
  );
  assert.equal(
    (await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]
      .runtime_environment,
    production ? "production" : "development",
  );
  await db
    .begin(async (tx) => {
      const nested = new Proxy(tx, {
        get: (target, key) =>
          key === "begin" ? (callback) => tx.savepoint(callback) : Reflect.get(target, key),
      });
      const config = {
        db: nested,
        project: process.env.CLOUDHIKE_SOURCE_PROJECT_ID,
        identityKey: process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,
        lookupKey: process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,
        isActive: async () => true,
      };
      const binding = "A".repeat(43);
      const mail = [],
        accounts = nativeAccounts({
          ...config,
          origin: "https://www.afyadawa.co.tz",
          send: async (...args) => mail.push(args),
        }),
        sessions = createPrimarySessions(config),
        domains = businessDomains(nested, "afyadawa.co.tz");
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      const [plan] =
        await tx`select slug from public.subscription_plans where is_active is not false order by slug limit 1`;
      const name = "Address Test " + Date.now();
      const sign = async (label, businessName = name) => {
        const input = {
          email: label + "-" + Date.now() + "@example.invalid",
          password: "Subdomain-rollback-2026!",
          fullName: "Rollback fixture",
          registration: {
            business_name: businessName,
            business_type: "pharmacy",
            plan_slug: plan.slug,
            billing_choice: "trial",
          },
        };
        const result = await accounts.signUp(input),
          verify = mail.at(-1)[2].split("#native_verify=")[1];
        const identity = await accounts.redeem(verify);
        return { input, identity, id: result.user.id };
      };
      const a = await sign("subdomain-a"),
        b = await sign("subdomain-b");
      const records =
        await tx`select id,owner_id,business_subdomain,status from public.pharmacies where owner_id in (${a.id},${b.id}) order by business_subdomain`;
      const pa = records.find((p) => p.owner_id === a.id),
        pb = records.find((p) => p.owner_id === b.id);
      ok(
        pa.business_subdomain === businessSubdomainBase(name),
        "First address is generated from business name",
      );
      ok(pb.business_subdomain === pa.business_subdomain + "-2", "Collision gets unique suffix");
      ok(
        records.every((r) => r.status === "pending"),
        "Signup does not approve the businesses",
      );
      const before = records.length;
      await accounts.signUp(a.input);
      ok(
        (await tx`select id from public.pharmacies where owner_id in (${a.id},${b.id})`).length ===
          before,
        "Retry does not create another business or address",
      );
      const c = await sign("subdomain-c", "Admin");
      const [reserved] =
        await tx`select business_subdomain from public.pharmacies where owner_id=${c.id}`;
      ok(reserved.business_subdomain !== "admin", "Reserved names cannot become business hosts");
      await tx`update public.pharmacies set name='Changed display name' where id=${pa.id}`;
      ok(
        (await domains.resolve(pa.business_subdomain)).id === pa.id,
        "Name edit preserves address",
      );
      await assert.rejects(
        tx.savepoint(
          async (t) =>
            t`update public.pharmacies set business_subdomain='hijacked' where id=${pa.id}`,
        ),
      );
      checks++;
      const issued = await sessions.verifiedLink(a.id, a.identity.version),
        actor = await sessions.authenticate(issued.token);
      ok(
        (await domains.authorize(actor, pa.business_subdomain)).id === pa.id,
        "Owner is authorized for its business",
      );
      await assert.rejects(domains.authorize(actor, pb.business_subdomain));
      checks++;
      await assert.rejects(domains.resolve("not-registered-" + Date.now()));
      checks++;
      const grant = await domains.transfer(actor, issued.token, pa.business_subdomain, binding),
        token = grant.url.split("#business_login=")[1].split("&")[0];
      ok(
        grant.url.startsWith("https://" + pa.business_subdomain + ".afyadawa.co.tz/auth#"),
        "Transfer binds destination",
      );
      await assert.rejects(domains.consume(token, pb.business_subdomain, binding));
      checks++;
      await assert.rejects(domains.consume(token, pa.business_subdomain, "B".repeat(43)));
      checks++;
      const redeemed = await domains.consume(token, pa.business_subdomain, binding);
      ok(redeemed.id === a.id, "Target redeems owner grant");
      await assert.rejects(domains.consume(token, pa.business_subdomain, binding));
      checks++;
      const expired = await domains.transfer(actor, issued.token, pa.business_subdomain, binding);
      await tx`update afyadawa_primary.business_login_transfers set expires_at=now()-interval '1 minute'`;
      await assert.rejects(
        domains.consume(
          expired.url.split("#business_login=")[1].split("&")[0],
          pa.business_subdomain,
          binding,
        ),
      );
      checks++;
      const revoked = await domains.transfer(actor, issued.token, pa.business_subdomain, binding);
      await sessions.logout(issued.token, issued.csrf, false);
      await assert.rejects(
        domains.consume(
          revoked.url.split("#business_login=")[1].split("&")[0],
          pa.business_subdomain,
          binding,
        ),
      );
      checks++;
      await tx`select set_config('request.jwt.claim.sub',${a.id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
      const [boundaries] =
        await tx`select public.user_belongs_to_pharmacy(${pb.id}) other_tenant,public.can_write_pharmacy(${pa.id},ARRAY['manager']::public.user_role[]) pending_write`;
      ok(
        !boundaries.other_tenant && !boundaries.pending_write,
        "Tenant and pending subscription write boundaries remain enforced",
      );
      throw Object.assign(new Error("ROLLBACK_FIXTURE"), { fixture: true });
    })
    .catch((error) => {
      if (!error.fixture) throw error;
    });
  console.log(
    `${checks} ${production ? "production" : "development"} business subdomain/signup/transfer checks passed; fixtures rolled back.`,
  );
} catch (e) {
  console.error({ code: e.code, message: e.message, where: e.where });
  process.exitCode = 1;
} finally {
  await db.end({ timeout: 2 });
}
