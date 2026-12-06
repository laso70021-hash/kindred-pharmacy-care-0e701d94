import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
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
const service = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
assert.ok([service.DATABASE_URL, service.DIRECT_URL].includes(process.env.CLOUDHIKE_DATABASE_URL));
Object.assign(process.env, {
  NODE_ENV: "production",
  CLOUDHIKE_AUTH_DEVELOPMENT: "0",
  CLOUDHIKE_AUTH_LOCAL_PREVIEW: "0",
  CLOUDHIKE_PRIMARY_ENABLED: "1",
  CLOUDHIKE_AUTH_ORIGIN: "https://kindred-pharmacy-care-0e701d94.vercel.app",
});
try {
  const { handlePrimaryAuth } = await import("../src/lib/primary-auth-handler.server.ts");
  const r = await handlePrimaryAuth(
    new Request(process.env.CLOUDHIKE_AUTH_ORIGIN + "/api/cloudhike-auth"),
  );
  const result = await r.json();
  assert.equal(r.status, 401);
  assert.equal(result.code, "INVALID_SESSION");
  await writeFile(
    "tmp/production-runtime-verification.json.local",
    JSON.stringify({
      realProductionPool: true,
      status: r.status,
      code: result.code,
      activationGatePassed: true,
    }),
  );
  console.log(
    JSON.stringify({
      realProductionPool: true,
      status: r.status,
      code: result.code,
      activationGatePassed: true,
    }),
  );
} finally {
  for (const db of globalThis.__afyadawaPrimaryPools?.values() ?? []) await db.end({ timeout: 1 });
}
