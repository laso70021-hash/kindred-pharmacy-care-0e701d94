// Server-only operator setup. Credentials stay in ignored environment files.
import { createClient } from "@supabase/supabase-js";
const mode = process.argv[2] || "--status";
if (!["--status", "--sync", "--enable"].includes(mode))
  throw new Error("Use --status, --sync or --enable");
const origin = process.env.CLOUDHIKE_MIRROR_ORIGIN || "http://127.0.0.1:8081";
const secret = process.env.CLOUDHIKE_MIRROR_SECRET;
if (!secret) throw new Error("Missing worker authorization setting");
async function worker(method = "GET") {
  const response = await fetch(new URL("/api/internal/cloudhike-mirror", origin), {
    method,
    headers: { Authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(240000),
  });
  if (!response.ok)
    throw new Error(
      `Protected worker returned HTTP ${response.status}; existing sale IDs and reservations are retained.`,
    );
  return response.json();
}
if (mode === "--enable") {
  const status = await worker();
  if (!status.standby)
    throw new Error(
      "Deploy the continuity-enabled worker and its identity secret before enabling source reservations.",
    );
  const source = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await source.rpc("continuity_configure", { _enabled: true });
  if (error) throw new Error("Could not enable the source reservation policy");
}
if (mode !== "--status") console.log(JSON.stringify(await worker("POST")));
const status = await worker();
console.log(JSON.stringify(status));
if (mode === "--enable" && !status.standby?.ready)
  throw new Error(
    "Reservations are not ready yet. Check the worker before declaring failover active.",
  );
