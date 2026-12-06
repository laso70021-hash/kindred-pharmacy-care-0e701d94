// Read-only comparison of the UI permission evaluator and production SQL.
import postgres from "postgres";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { registerHooks } from "node:module";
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
const { hasPermission } = await import("../src/lib/access.ts");
const { resolveWorkspaceRole } = await import("../src/lib/workspace.ts");
const { executeCloudQuery } = await import("../src/lib/cloudhike-query.server.ts");
const service = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
assert.ok([service.DATABASE_URL, service.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL));
const db = postgres(process.env.CLOUDHIKE_DIRECT_URL, { max: 1, prepare: false });
let comparisons = 0,
  managerChecks = 0;
try {
  const fixtures = await db.begin("read only", async (tx) => {
    assert.equal(
      (
        await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`
      )[0].runtime_environment,
      "production",
    );
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const businesses = await tx`select id,owner_id,business_type from pharmacies`;
    const memberships =
      await tx`select m.user_id,m.pharmacy_id,m.role,m.branch_id,m.branch_ids from pharmacy_memberships m where m.is_active and coalesce(m.employment_status,'active')<>'inactive'`;
    const admins = await tx`select user_id from user_roles where role='super_admin'`;
    const branches = await tx`select id,pharmacy_id from branches`;
    return { businesses, memberships, admins, branches };
  });
  const actors = [
    ...fixtures.memberships,
    ...fixtures.businesses.flatMap((b) => [
      { user_id: b.owner_id, pharmacy_id: b.id, role: "owner" },
      ...fixtures.admins.map((a) => ({ user_id: a.user_id, pharmacy_id: b.id, role: "admin" })),
    ]),
  ];
  for (const actor of actors) {
    actor.role = resolveWorkspaceRole(
      actor.user_id,
      fixtures.businesses.find((b) => b.id === actor.pharmacy_id).owner_id,
      fixtures.admins.some((a) => a.user_id === actor.user_id),
      actor.role,
    );
    await db.begin("read only", async (tx) => {
      await tx`select set_config('request.jwt.claim.sub',${actor.user_id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
      const [snapshot] = await tx`select business_access_snapshot(${actor.pharmacy_id}) data`;
      const business = fixtures.businesses.find((b) => b.id === actor.pharmacy_id);
      const ws = {
        id: actor.pharmacy_id,
        role: actor.role,
        status: "active",
        business_type: business.business_type,
        assigned_branch_ids: ["owner", "admin"].includes(actor.role)
          ? null
          : actor.branch_ids?.length
            ? actor.branch_ids
            : actor.branch_id
              ? [actor.branch_id]
              : null,
        access: snapshot.data,
      };
      const scopes = [
        null,
        ...fixtures.branches.filter((b) => b.pharmacy_id === actor.pharmacy_id).map((b) => b.id),
        crypto.randomUUID(),
      ];
      for (const branch of scopes) {
        const grants =
          await tx`select permission,has_business_permission(${actor.pharmacy_id},${branch}::uuid,permission,false) allowed from unnest(business_permission_codes()) permission`;
        for (const g of grants) {
          // Owners/admins are deliberately UI-wide; SQL still validates branch existence.
          if (branch && !fixtures.branches.some((b) => b.id === branch)) {
            assert.equal(g.allowed, false);
            comparisons++;
            continue;
          }
          assert.equal(
            hasPermission(ws, g.permission, branch),
            g.allowed,
            `${actor.role}: ${g.permission} / ${branch === null ? "organization" : "branch"}`,
          );
          comparisons++;
        }
      }
      const allowed =
        hasPermission(ws, "branches.create", null) ||
        hasPermission(ws, "branches.manage", null) ||
        fixtures.branches
          .filter((b) => b.pharmacy_id === actor.pharmacy_id)
          .some((b) => hasPermission(ws, "branches.manage", b.id));
      const nested = new Proxy(tx, {
        get(target, key) {
          return key === "begin" ? (fn) => tx.savepoint(fn) : Reflect.get(target, key);
        },
      });
      let result;
      try {
        result = await executeCloudQuery(
          nested,
          { id: actor.user_id, email: "", version: "read-only-role-check", method: "password" },
          {
            kind: "rpc",
            name: "branch_manager_choices",
            args: { _pharmacy: actor.pharmacy_id },
            requestId: crypto.randomUUID(),
          },
        );
      } catch (error) {
        assert.equal(allowed, false);
        assert.equal(error.code, "42501");
        managerChecks++;
        return;
      }
      assert.equal(result.error === null, allowed, `Manager choices: ${actor.role}`);
      if (allowed) {
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        const managers =
          await tx`select distinct user_id from pharmacy_memberships where pharmacy_id=${actor.pharmacy_id} and role='manager' and is_active and coalesce(employment_status,'active')<>'inactive'`;
        assert.deepEqual(
          result.data.map((r) => r.value).sort(),
          managers.map((r) => r.user_id).sort(),
        );
        assert.ok(result.data.every((r) => Object.keys(r).sort().join(",") === "label,value"));
      }
      managerChecks++;
    });
  }
  console.log(
    JSON.stringify({
      readOnly: true,
      actors: actors.length,
      comparisons,
      managerChecks,
      roles: [...new Set(actors.map((a) => a.role))],
    }),
  );
} finally {
  await db.end({ timeout: 1 });
}
