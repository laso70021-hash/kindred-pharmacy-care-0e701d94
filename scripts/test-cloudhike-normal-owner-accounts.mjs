import postgres from "postgres";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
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
const { executeCloudQuery } = await import("../src/lib/cloudhike-query.server.ts");
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if (
  !target ||
  process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== "1" ||
  [process.env.CLOUDHIKE_DATABASE_URL, process.env.CLOUDHIKE_DIRECT_URL].includes(target)
)
  throw Error("Explicit development database required");
const db = postgres(target, { max: 1, prepare: false, connect_timeout: 15, onnotice() {} });
const rollback = Error("Verified rollback");
try {
  await db.begin(async (tx) => {
    assert.equal(
      (
        await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`
      )[0]?.runtime_environment,
      "development",
    );
    const nested = new Proxy(tx, {
      get(target, key) {
        return key === "begin" ? (callback) => tx.savepoint(callback) : Reflect.get(target, key);
      },
    });
    const config = {
      db: nested,
      project: process.env.CLOUDHIKE_SOURCE_PROJECT_ID,
      identityKey: process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,
      lookupKey: process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,
    };
    const messages = [];
    const accounts = nativeAccounts({
      ...config,
      origin: "http://127.0.0.1:5173",
      send: async (...args) => messages.push(args),
    });
    const sessions = createPrimarySessions({ ...config, isActive: async () => true });
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const [admin] =
      await tx`select user_id from public.user_roles where role::text='super_admin' limit 1`;
    const [plan] =
      await tx`select slug from public.subscription_plans where is_active is not false order by slug limit 1`;
    assert.ok(admin && plan, "Development administrator and plan required");
    for (const type of ["pharmacy", "supplier"]) {
      const email = `normal-${type}-${randomUUID()}@example.invalid`,
        password = randomBytes(24).toString("base64url");
      const signup = await accounts.signUp({
        email,
        password,
        fullName: `Rollback normal ${type} owner`,
        registration: {
          business_name: `Rollback normal ${type}`,
          business_type: type,
          plan_slug: plan.slug,
          billing_choice: "trial",
        },
      });
      const token = messages.at(-1)[2].split("#native_verify=")[1];
      await accounts.redeem(token);
      await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.role','authenticated',true),set_config('request.jwt.claim.sub',${admin.user_id},true)`;
      const [business] =
        await tx`select id,owner_id from public.pharmacies where owner_id=${signup.user.id}`;
      assert.ok(business);
      await tx`select public.review_registration(${business.id},'approve','Rollback normal-account verification')`;
      const login = await sessions.password(email, password, "rollback-normal-owner");
      const actor = await sessions.authenticate(login.token, login.csrf);
      assert.equal(actor.id, business.owner_id);
      const platform = await executeCloudQuery(nested, actor, {
        kind: "rpc",
        name: "is_platform_admin",
        args: {},
        requestId: randomUUID(),
      });
      assert.equal(platform.error, null);
      assert.equal(
        platform.data,
        false,
        "Normal owner must not have platform administrator access",
      );
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      const roles =
        await tx`select role::text as role from public.user_roles where user_id=${actor.id}`;
      assert.ok(
        roles.some((r) => r.role === (type === "pharmacy" ? "pharmacy_owner" : "supplier")),
      );
      assert.ok(!roles.some((r) => ["super_admin", "admin"].includes(r.role)));
      if(type==='supplier'&&process.argv.includes('--purchasing')){
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        const branch=randomUUID(),vendor=randomUUID(),product=randomUUID();
        await tx`insert into public.branches(id,pharmacy_id,name,code) values(${branch},${business.id},'Rollback purchasing warehouse','ROLLPUR')`;
        await tx`insert into public.suppliers(id,pharmacy_id,name) values(${vendor},${business.id},'Rollback upstream vendor')`;
        await tx`insert into public.products(id,pharmacy_id,name,selling_price,cost_price,unit_of_measurement) values(${product},${business.id},'Rollback purchasing product',150,100,'tablet')`;
        const action=async(name,payload,key=randomUUID())=>{
          const result=await executeCloudQuery(nested,actor,{kind:'rpc',name:'supplier_purchasing_action',args:{_business:business.id,_branch:branch,_action:name,_payload:payload,_request:key},requestId:randomUUID()});
          assert.equal(result.error,null,JSON.stringify(result.error));return result.data;
        };
        const order=await action('save_order',{supplier_id:vendor,category:'wholesale',tax_rate:18,items:[{product_id:product,quantity:10,unit_cost:100}]});
        await action('submit_order',{id:order,revision:1});
        const [line]=await tx`select id from afyadawa_private.purchasing_lines where order_id=${order}`;
        const receiptPayload={supplier_id:vendor,order_id:order,category:'wholesale',tax_rate:18,invoice:'ROLLBACK-NORMAL-INVOICE',received_date:new Date().toISOString().slice(0,10),items:[{line_id:line.id,product_id:product,quantity:4,unit_cost:100,selling_price:150,batch_number:'ROLLNORMAL',expiry_date:'2030-12-31'}]};
        const receiptKey=randomUUID(),receipt=await action('receive',receiptPayload,receiptKey);
        assert.equal(await action('receive',receiptPayload,receiptKey),receipt);
        const [state]=await tx`select status from afyadawa_private.purchasing_orders where id=${order}`;assert.equal(state.status,'partial');
        const [item]=await tx`select id,batch_id from afyadawa_private.purchasing_receipt_items where receipt_id=${receipt}`;
        const ret=await action('request_return',{item_id:item.id,quantity:2,reason:'Rollback normal supplier return'});
        const reviewKey=randomUUID();await action('approve_return',{id:ret,note:'Supplier agreement ROLLBACK'},reviewKey);await action('approve_return',{id:ret,note:'Supplier agreement ROLLBACK'},reviewKey);
        const refundKey=randomUUID(),refund={id:ret,amount:236,method:'bank',reference:'ROLLBACK-NORMAL-REFUND'};
        await action('record_refund',refund,refundKey);await action('record_refund',refund,refundKey);
        const [stock]=await tx`select quantity from public.inventory_batches where id=${item.batch_id}`;assert.equal(stock.quantity,2);
        const [refundTotal]=await tx`select sum(amount)::text total,count(*)::int count from afyadawa_private.purchasing_refunds where return_id=${ret}`;assert.equal(Number(refundTotal.total),236);assert.equal(refundTotal.count,1);
        console.log('PASS signed-in normal supplier: purchase creation, owner approval, partial receiving, return, refund and same-key retries; stock 0 → 4 → 2 exactly once');
      }
      await sessions.logout(login.token, login.csrf);
      console.log(
        `PASS authenticated normal ${type} owner: provider role verified, platform administrator false`,
      );
    }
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
if (!process.exitCode)
  console.log("PASS all normal-account fixtures and sessions rolled back; no emails sent");
