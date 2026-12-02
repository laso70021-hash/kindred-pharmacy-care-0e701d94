import { createECDH, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key || !process.env.RESEND_API_KEY)
  throw new Error("Server Supabase and Resend settings are required.");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: old, error: readError } = await db.rpc("get_shift_start_delivery_config");
if (readError) throw new Error("Could not read channel configuration.");
const ec = createECDH("prime256v1");
ec.generateKeys();
const privateBytes = ec.getPrivateKey();
const privateKey = Buffer.concat([Buffer.alloc(32 - privateBytes.length), privateBytes]).toString(
  "base64url",
);
const config = {
  ...old,
  vapid_public: old?.vapid_public || ec.getPublicKey().toString("base64url"),
  vapid_private: old?.vapid_private || privateKey,
  cron_secret: old?.cron_secret || randomBytes(40).toString("base64url"),
  resend_key: process.env.RESEND_API_KEY,
  worker_url: `${url.replace(/\/$/, "")}/functions/v1/shift-reminders-dispatch`,
  app_origin: process.env.APP_ORIGIN || "https://www.afyadawa.co.tz",
};
const { error } = await db.rpc("configure_shift_start_delivery", { _config: config });
if (error) throw new Error("Could not configure reminder provider secrets.");
console.log(JSON.stringify({ configured: true, keysRetained: !!old?.vapid_public }));
