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
const { executeCloudQuery } = await import("../src/lib/cloudhike-query.server.ts");
const { createPrimarySessions } = await import("../src/lib/primary-session.server.ts");
import { randomUUID, createHmac } from "node:crypto";
const production = process.argv.includes("--production-rollback");
if (production) {
  const { readFile } = await import("node:fs/promises");
  const { parseEnv } = await import("node:util");
  const service = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
  assert.ok([service.DATABASE_URL, service.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL));
  assert.notEqual(process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL);
} else if (process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== "1") throw Error("Development only");
const db = postgres(
  production ? process.env.CLOUDHIKE_DIRECT_URL : process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,
  { max: 1, prepare: false, onnotice() {} },
);
const rollback = new Error("ROLLBACK_TEST");
let checks = 0;
try {
  await db.begin(async (tx) => {
    assert.equal(
      (
        await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`
      )[0]?.runtime_environment,
      production ? "production" : "development",
    );
    const nested = new Proxy(tx, {
      get(target, key) {
        return key === "begin" ? (callback) => tx.savepoint(callback) : Reflect.get(target, key);
      },
    });
    const messages = [];
    const accounts = nativeAccounts({
      db: nested,
      project: process.env.CLOUDHIKE_SOURCE_PROJECT_ID,
      identityKey: process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,
      lookupKey: process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,
      origin: "http://127.0.0.1:8080",
      send: async (...args) => {
        if (!args[3].startsWith("registration-notice:")) messages.push(args);
      },
    });
    const email = "native-rollback-test@example.invalid",
      password = "Test-private-pass-2026!";
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const [plan] =
      await tx`select slug from public.subscription_plans where is_active is not false order by slug limit 1`;
    const signup = await accounts.signUp({
      email,
      password,
      fullName: "Rollback test",
      registration: {
        business_name: "Rollback test business",
        business_type: "pharmacy",
        plan_slug: plan.slug,
        billing_choice: "trial",
      },
    });
    assert.ok(signup.user.id);
    checks++;
    const [business] =
      await tx`select status from public.pharmacies where owner_id=${signup.user.id}`;
    assert.equal(business.status, "pending");
    checks++;
    const verify = messages[0][2].split("#native_verify=")[1];
    assert.equal(verify.length, 43);
    checks++;
    const [{envelope:beforeVerification}] = await tx`select envelope from afyadawa_primary.credentials where user_id=${signup.user.id}`;
    const repeated=await accounts.signUp({email,password:'Different-private-pass-2026!',fullName:'Repeated signup'});
    assert.equal(repeated.user.id,signup.user.id);checks++;
    const [businessCount]=await tx`select count(*)::int count from public.pharmacies where owner_id=${signup.user.id}`;
    assert.equal(businessCount.count,1);checks++;
    const [registrationFunction]=await tx`select pg_get_functiondef('public.create_registration(uuid,jsonb)'::regprocedure) definition`;
    assert.match(registrationFunction.definition,/pg_advisory_xact_lock\s*\(\s*hashtextextended\s*\(\s*'afyadawa:create_registration:'/i);checks++;
    await assert.rejects(nested.begin(async sp=>{
      await sp`select set_config('request.jwt.claim.sub',${signup.user.id},true)`;
      await sp`select public.create_registration(${signup.user.id},${sp.json({business_name:'Duplicate rollback business',business_type:'pharmacy',business_category:'Medicine',plan_slug:plan.slug,billing_choice:'trial'})})`;
    }),/This account already has a registration/);checks++;
    const [businessCountAfter]=await tx`select count(*)::int count from public.pharmacies where owner_id=${signup.user.id}`;
    assert.equal(businessCountAfter.count,1);checks++;
    const identity = await accounts.redeem(verify);
    assert.equal(identity.id, signup.user.id);
    checks++;
    const {openIdentity}=await import('../src/lib/continuity-identity.server.ts');
    const [{envelope:afterVerification}] = await tx`select envelope from afyadawa_primary.credentials where user_id=${signup.user.id}`;
    const openCredential=value=>openIdentity(value,process.env.CLOUDHIKE_SOURCE_PROJECT_ID,signup.user.id,process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,'primary');
    assert.equal(openCredential(beforeVerification).passwordHash,openCredential(afterVerification).passwordHash);
    checks++;
    const firstSessions=createPrimarySessions({db:nested,project:process.env.CLOUDHIKE_SOURCE_PROJECT_ID,identityKey:process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,lookupKey:process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,isActive:async()=>true});
    const firstLogin=await firstSessions.password(email,password,'first-signup-rollback');
    assert.equal(firstLogin.user.id,signup.user.id);checks++;
    await assert.rejects(firstSessions.password(email,'Different-private-pass-2026!','first-signup-rollback'),error=>error.code==='AUTH_REJECTED');checks++;
    await firstSessions.logout(firstLogin.token,firstLogin.csrf);
    await assert.rejects(accounts.redeem(verify));
    checks++;
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const [role] =
      await tx`select count(*)::int count from public.user_roles where user_id=${identity.id}`;
    assert.equal(role.count, 0);
    checks++;
    await accounts.requestReset(email);
    const reset = messages.at(-1)[2].split("#native_reset=")[1];
    await accounts.requestReset(email);
    const latestReset = messages.at(-1)[2].split("#native_reset=")[1];
    const loginBucket=value=>createHmac('sha256',process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY).update(value).digest('hex');
    const emailBucket=loginBucket('email:'+email),addressBucket=loginBucket('ip:reset-recovery-rollback');
    await tx`insert into afyadawa_primary.login_limits(key_hash,window_start,attempts) values(${emailBucket},clock_timestamp(),10),(${addressBucket},clock_timestamp(),2) on conflict(key_hash) do update set attempts=excluded.attempts,window_start=excluded.window_start`;
    await assert.rejects(firstSessions.password(email,password,'reset-recovery-rollback'),error=>error.code==='AUTH_RATE_LIMITED');checks++;
    const changed = await accounts.redeem(latestReset, "Changed-private-pass-2026!");
    assert.notEqual(changed.version, identity.version);
    checks++;
    assert.equal((await tx`select count(*)::int n from afyadawa_primary.login_limits where key_hash=${emailBucket}`)[0].n,0);checks++;
    assert.equal((await tx`select attempts from afyadawa_primary.login_limits where key_hash=${addressBucket}`)[0].attempts,3);checks++;
    // Known credentials belong only to this rollback fixture. Real passwords are untouched.
    const sessions = createPrimarySessions({
      db: nested,
      project: process.env.CLOUDHIKE_SOURCE_PROJECT_ID,
      identityKey: process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,
      lookupKey: process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,
      isActive: async () => true,
    });
    const login = await sessions.password(email, "Changed-private-pass-2026!", "rollback-fixture");
    assert.equal(login.user.id, identity.id);
    checks++;
    assert.equal((await sessions.authenticate(login.token, login.csrf)).id, identity.id);
    checks++;
    await assert.rejects(sessions.authenticate(login.token, "x".repeat(43)));
    checks++;
    await sessions.logout(login.token, login.csrf);
    await assert.rejects(sessions.authenticate(login.token));
    checks++;
    const googleAccount = {
      subject: "rollback-" + randomUUID(),
      email: "google-" + randomUUID() + "@example.invalid",
      fullName: "Google rollback",
      registration: {
        business_name: "Google rollback business",
        business_type: "pharmacy",
        plan_slug: plan.slug,
        billing_choice: "trial",
      },
    };
    const registered = await accounts.googleSignUp(googleAccount);
    const googleLogin = await sessions.google(googleAccount.subject);
    assert.equal(googleLogin.user.id, registered.user.id);
    assert.equal((await sessions.authenticate(googleLogin.token)).method, "google");
    const [pending] =
      await tx`select status from public.pharmacies where owner_id=${registered.user.id}`;
    assert.equal(pending.status, "pending");
    const otherSubject = "rollback-" + randomUUID();
    await assert.rejects(
      accounts.googleSignUp({ ...googleAccount, subject: otherSubject }),
      /already has/,
    );
    await assert.rejects(sessions.google(otherSubject), { code: "GOOGLE_ACCOUNT_NOT_MIGRATED" });
    await sessions.logout(googleLogin.token, googleLogin.csrf);
    checks += 5;
    if (production && process.argv.includes("--http")) {
      const origin = "https://kindred-pharmacy-care-0e701d94.vercel.app";
      Object.assign(process.env, {
        CLOUDHIKE_AUTH_ORIGIN: origin,
        CLOUDHIKE_AUTH_DEVELOPMENT: "0",
        CLOUDHIKE_AUTH_LOCAL_PREVIEW: "0",
        CLOUDHIKE_PRIMARY_ENABLED: "1",
      });
      globalThis.__afyadawaPrimaryPools = new Map([
        [process.env.CLOUDHIKE_DATABASE_URL, nested],
        ["auth:" + process.env.CLOUDHIKE_DATABASE_URL, nested],
      ]);
      const { handlePrimaryAuth } = await import("../src/lib/primary-auth-handler.server.ts");
      const post = (body, headers = {}) =>
        handlePrimaryAuth(
          new Request(origin + "/api/cloudhike-auth", {
            method: "POST",
            headers: { origin, "content-type": "application/json", ...headers },
            body: JSON.stringify(body),
          }),
        );
      const response = await post({
        action: "password",
        email,
        password: "Changed-private-pass-2026!",
      });
      assert.equal(response.status, 200);
      checks++;
      const cookie = response.headers.get("set-cookie");
      assert.match(cookie, /HttpOnly/);
      assert.match(cookie, /Secure/);
      checks += 2;
      const cookieHeader = cookie.split(";")[0];
      const state = await response.json();
      const hydrated = await handlePrimaryAuth(
        new Request(origin + "/api/cloudhike-auth", { headers: { cookie: cookieHeader } }),
      );
      assert.equal(hydrated.status, 200);
      assert.equal((await hydrated.json()).user.id, identity.id);
      checks += 2;
      assert.equal(
        (await post({ action: "logout" }, { cookie: cookieHeader, "x-afyadawa-csrf": "invalid" }))
          .status,
        403,
      );
      checks++;
      assert.equal(
        (await post({ action: "logout" }, { cookie: cookieHeader, "x-afyadawa-csrf": state.csrf }))
          .status,
        200,
      );
      checks++;
      assert.equal(
        (
          await handlePrimaryAuth(
            new Request(origin + "/api/cloudhike-auth", { headers: { cookie: cookieHeader } }),
          )
        ).status,
        401,
      );
      checks++;
      const { readFile } = await import("node:fs/promises");
      const { parseEnv } = await import("node:util");
      const provider = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
      process.env.CLOUDHIKE_AUTH_URL = provider.AUTH_URL;
      process.env.CLOUDHIKE_AUTH_PUBLISHABLE_KEY = provider.AUTH_PUBLISHABLE_KEY;
      const providerUser = randomUUID().replaceAll("-", ""),
        providerEmail = "google-" + randomUUID() + "@example.invalid",
        subject = "rollback-google-" + randomUUID();
      await tx`insert into auth."user"(id,name,email,"emailVerified","createdAt","updatedAt") values(${providerUser},'Rollback Google',${providerEmail},true,clock_timestamp(),clock_timestamp())`;
      await tx`insert into auth.account(id,"accountId","providerId","userId","createdAt","updatedAt") values(${randomUUID()},${subject},'google',${providerUser},clock_timestamp(),clock_timestamp())`;
      await tx`insert into afyadawa_primary.google_identities(subject,user_id) values(${subject},${identity.id})`;
      const flow = await post({ action: "google" });
      assert.equal(flow.status, 200);
      checks++;
      const providerTarget = new URL((await flow.json()).url);
      assert.equal(providerTarget.origin, new URL(provider.AUTH_URL).origin);
      checks++;
      const googleState = new URL(providerTarget.searchParams.get("to")).searchParams.get(
        "native_google",
      );
      const binding = flow.headers.get("set-cookie").split(";")[0];
      const originalFetch = globalThis.fetch;
      try {
        globalThis.fetch = async (url) => {
          assert.equal(String(url), provider.AUTH_URL.replace(/\/$/, "") + "/get-session");
          return Response.json({
            user: { id: providerUser, email: providerEmail, emailVerified: true },
            session: {
              userId: providerUser,
              expiresAt: new Date(Date.now() + 60000).toISOString(),
            },
          });
        };
        const complete = await post(
          {
            action: "cloudhike_google",
            state: googleState,
            token: "rollback-provider-session-token",
          },
          { cookie: binding },
        );
        assert.equal(complete.status, 200);
        assert.equal((await complete.json()).user.id, identity.id);
        checks += 2;
        assert.match(complete.headers.get("set-cookie"), /HttpOnly/);
        checks++;
        assert.equal(
          (
            await post(
              {
                action: "cloudhike_google",
                state: googleState,
                token: "rollback-provider-session-token",
              },
              { cookie: binding },
            )
          ).status,
          401,
        );
        checks++;
      } finally {
        globalThis.fetch = originalFetch;
      }
    }
    await assert.rejects(accounts.redeem(reset, password));
    checks++;
    await assert.rejects(accounts.redeem(latestReset, password));
    checks++;
    const actor = { id: identity.id, email, version: changed.version, method: "password" };
    await assert.rejects(accounts.updatePassword(actor, actor.id, "🔒".repeat(30)));
    checks++;
    for (const password_required of [true, false]) {
      const r = await executeCloudQuery(
        nested,
        actor,
        {
          kind: "table",
          table: "account_onboarding",
          operation: "INSERT",
          values: { user_id: identity.id, password_required },
          onConflict: [],
          requestId: randomUUID(),
        },
        true,
      );
      assert.equal(r.error, null);
      assert.equal(r.data[0].password_required, password_required);
      checks++;
    }
    await assert.rejects(
      accounts.invitation(actor, "other@example.invalid", "http://127.0.0.1:8080/set-password"),
    );
    checks++;
    await assert.rejects(
      accounts.updatePassword(actor, "00000000-0000-4000-8000-000000000000", password),
    );
    checks++;
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const [member] =
      await tx`select m.*,p.owner_id from public.pharmacy_memberships m join public.pharmacies p on p.id=m.pharmacy_id where p.owner_id is not null and m.access_role_id is not null and m.user_id<>p.owner_id and public.pharmacy_is_current(p.id) limit 1`;
    if (member) {
      const input = {
        kind: "table",
        table: "pharmacy_memberships",
        operation: "UPDATE",
        values: { is_active: member.is_active },
        filters: [{ column: "id", op: "eq", value: member.id }],
        requestId: randomUUID(),
      };
      await assert.rejects(executeCloudQuery(nested, actor, input));
      checks++;
      const rpc = {
        kind: "rpc",
        name: "set_staff_access",
        args: {
          _pharmacy: member.pharmacy_id,
          _membership: member.id,
          _profile: member.access_role_id,
          _branches: member.branch_ids?.length
            ? member.branch_ids
            : member.branch_id
              ? [member.branch_id]
              : [],
          _organization: member.organization_access,
          _overrides: member.branch_permissions ?? {},
          _active: member.is_active,
        },
        requestId: randomUUID(),
      };
      await assert.rejects(executeCloudQuery(nested, actor, rpc));
      checks++;
      const own = await executeCloudQuery(
        nested,
        { ...actor, id: member.owner_id },
        { ...rpc, requestId: randomUUID() },
      );
      assert.equal(own.error, null);
      checks++;
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      const [product] =
        await tx`select id from public.products where pharmacy_id=${member.pharmacy_id} limit 1`;
      if (product) {
        const path = member.pharmacy_id + "/" + randomUUID();
        await tx`insert into afyadawa_primary.file_links(bucket,path,object_key,owner_id,sha256,size) values('product-images',${path},${"rollback-only/" + path},${member.owner_id},${"0".repeat(64)},1)`;
        const image = {
          kind: "rpc",
          name: "attach_product_image",
          args: {
            _pharmacy: member.pharmacy_id,
            _product: product.id,
            _path: path,
            _if_missing: false,
          },
          requestId: randomUUID(),
        };
        await assert.rejects(executeCloudQuery(nested, actor, image));
        checks++;
        const owner = { ...actor, id: member.owner_id };
        assert.equal((await executeCloudQuery(nested, owner, image)).data, true);
        checks++;
        assert.equal(
          (
            await executeCloudQuery(nested, owner, {
              ...image,
              args: { ...image.args, _if_missing: true },
              requestId: randomUUID(),
            })
          ).data,
          false,
        );
        checks++;
        await assert.rejects(
          executeCloudQuery(nested, owner, {
            ...image,
            args: { ...image.args, _path: member.pharmacy_id + "/" + randomUUID() },
            requestId: randomUUID(),
          }),
        );
        checks++;
      }
    }
    await accounts.requestReset("unknown@example.invalid");
    assert.equal(messages.length, 4);
    checks++;
    console.log(
      `CloudHike account checks passed: ${checks}; no emails sent; test records rolled back`,
    );
    throw rollback;
  });
} catch (error) {
  if (error !== rollback) {
    console.error({ code: error.code, message: error.message });
    process.exitCode = 1;
  }
} finally {
  await db.end({ timeout: 2 });
}
if (production && !process.exitCode) {
  const { writeFile } = await import("node:fs/promises");
  await writeFile(
    "tmp/production-account-verification.json.local",
    JSON.stringify({
      production: true,
      checks,
      rollbackOnly: true,
      emailsSent: 0,
      passwordLogin: true,
      sessionCsrf: true,
      passwordRecovery: true,
      httpLoginVerified: process.argv.includes("--http"),
      roleBoundaries: true,
    }),
  );
}
