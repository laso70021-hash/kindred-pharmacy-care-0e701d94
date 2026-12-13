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
      await t`select set_config('afyadawa.rpc_definer','on',true)`;
      const [definition] =
        await t`select pg_get_functiondef('afyadawa_private.next_business_document_sequence(uuid,text)'::regprocedure) d`;
      assert.match(definition.d, /pg_advisory_xact_lock/);
      checks++;
      const [constraint] =
        await t`select pg_get_constraintdef(oid) d from pg_constraint where conrelid='business_documents'::regclass and conname='business_documents_pharmacy_id_doc_number_key'`;
      assert.match(constraint.d, /UNIQUE \(pharmacy_id, doc_number\)/);
      checks++;
      const nested = new Proxy(t, {
        get(v, k) {
          return k === "begin" ? (fn) => t.savepoint(fn) : Reflect.get(v, k);
        },
      });
      const businesses =
        await t`select distinct on(business_type) id,owner_id,business_type from pharmacies where pharmacy_is_current(id) and owner_id is not null order by business_type,created_at`;
      assert.equal(businesses.length, 2);
      for (const business of businesses) {
        const payload = {
          customer: { name: "Rollback-only invoice" },
          items: [{ name: "Test line", quantity: 1, unit_price: 1250 }],
          discount: 0,
          tax_rate: 0,
        };
        const create = async (request, user = business.owner_id, body = payload) =>
          (
            await executeCloudQuery(
              nested,
              { id: user, email: "", method: "password", version: "invoice-number-test" },
              {
                kind: "rpc",
                name: "create_workspace_document",
                args: {
                  _pharmacy: business.id,
                  _type: "invoice",
                  _payload: body,
                  _request: request,
                },
                requestId: randomUUID(),
              },
            )
          ).data;
        const ids = [],
          requests = [];
        for (let i = 0; i < 8; i++) {
          const request = randomUUID();
          requests.push(request);
          ids.push(await create(request));
        }
        assert.equal(new Set(ids).size, 8);
        checks++;
        const rows =
          await t`select id,doc_number from business_documents where id=any(${ids}::uuid[])`;
        assert.equal(rows.length, 8);
        assert.equal(new Set(rows.map((r) => r.doc_number)).size, 8);
        checks += 2;
        assert.ok(rows.every((r) => /^INV\d{3,}$/.test(r.doc_number)));
        checks++;
        assert.equal(await create(requests[0]), ids[0]);
        checks++;
        await assert.rejects(
          () => create(requests[0], business.owner_id, { ...payload, notes: "Changed request" }),
          /different details|already used/i,
        );
        checks++;
        await assert.rejects(
          () => create(randomUUID(), randomUUID()),
          /denied|required|access|permission/i,
        );
        checks++;
        await t`select set_config('afyadawa.rpc_definer','on',true)`;
        await assert.rejects(
          () =>
            t.savepoint(
              (tx) =>
                tx`insert into business_documents(pharmacy_id,doc_type,doc_number) values(${business.id},'invoice',${rows[0].doc_number})`,
            ),
          (e) => e.code === "23505",
        );
        checks++;
        assert.equal(
          (await t`select count(*)::int n from business_documents where id=any(${ids}::uuid[])`)[0]
            .n,
          8,
        );
        checks++;
      }
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  console.log(
    JSON.stringify({
      passed: checks,
      serverCounterLock: true,
      uniqueDatabaseConstraint: true,
      retryKeepsSameId: true,
      supplierAndPharmacy: true,
      allFixturesRolledBack: true,
    }),
  );
} catch (e) {
  console.error({ code: e.code, message: e.message, where: e.where, stack: e.stack });
  process.exitCode = 1;
} finally {
  await db.end({ timeout: 2 });
}
