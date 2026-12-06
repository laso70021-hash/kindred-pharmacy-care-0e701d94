import { spawnSync } from "node:child_process";

const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if (
  !target ||
  process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== "1" ||
  target === process.env.CLOUDHIKE_DATABASE_URL ||
  target === process.env.CLOUDHIKE_DIRECT_URL
)
  throw new Error("A separate, explicit CloudHike development database is required");

// No schema application, production writes, email delivery or model calls.
// Mutation suites contain their fixtures inside rollback-only transactions.
const scripts = [
  "verify-cloudhike-backend.mjs",
  "test-cloudhike-dashboard-scope.mjs",
  "test-cloudhike-optional-prescription-pos.mjs",
  "test-cloudhike-supplier-pos.mjs",
  "test-cloudhike-procurement.mjs",
  "test-cloudhike-receiving-orders.mjs",
  "test-cloudhike-role-refresh.mjs",
  "test-cloudhike-accounts.mjs",
  "verify-admin-overview.mjs",
  "verify-dashboard-native-report.mjs",
  "verify-inventory-performance.mjs",
];
for (const script of scripts) {
  const result = spawnSync(
    process.execPath,
    ["--experimental-transform-types", `scripts/${script}`],
    { stdio: "inherit", windowsHide: true },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log("CloudHike backend checks passed; operational fixtures rolled back.");
