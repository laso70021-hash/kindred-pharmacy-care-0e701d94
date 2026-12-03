// Run with node --env-file=.env.local scripts/cloudhike-mirror.mjs --status|--sync|--configure-schedule
import { createClient } from "@supabase/supabase-js";

const mode = process.argv[2] || "--status";
if (mode === "--configure-schedule") {
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await db.rpc("configure_cloudhike_mirror", {
    _secret: process.env.CLOUDHIKE_MIRROR_SECRET,
  });
  if (error)
    throw new Error(
      "Mirror scheduler not configured. Apply the source migration and deploy the authenticated worker first.",
    );
  console.log(
    "One-way mirror scheduled every five minutes. Automatic write failover remains disabled.",
  );
} else {
  if (!["--sync", "--status", "--full"].includes(mode))
    throw new Error("Use --status, --sync, --full or --configure-schedule");
  const secret = process.env.CLOUDHIKE_MIRROR_SECRET;
  if (!secret) throw new Error("Missing server-only CLOUDHIKE_MIRROR_SECRET");
  const origin = process.env.CLOUDHIKE_MIRROR_ORIGIN || "http://127.0.0.1:8081";
  const response = await fetch(
    new URL(`/api/internal/cloudhike-mirror${mode === "--full" ? "?full=1" : ""}`, origin),
    {
      method: mode === "--status" ? "GET" : "POST",
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(240000),
    },
  );
  if (!response.ok)
    throw new Error(
      `Mirror ${mode} failed (HTTP ${response.status}). No source records were changed.`,
    );
  console.log(JSON.stringify(await response.json()));
}
