import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { bulkTx, authorizeBulk, type BulkContext } from "./bulk-import-context.server";
import { bulkSheetFromGrid } from "./bulk-import-parse.server";
import { BULK_LIMITS } from "./bulk-import";
const scope = "https://www.googleapis.com/auth/spreadsheets.readonly";
const callback = () =>
  new URL("/api/imports/google/callback", process.env["CLOUDHIKE_AUTH_ORIGIN"]).href;
function credentials() {
  const client_id = process.env["GOOGLE_SHEETS_CLIENT_ID"],
    client_secret = process.env["GOOGLE_SHEETS_CLIENT_SECRET"];
  if (!client_id || !client_secret)
    throw new Error("Private Google Sheets access needs the Google Sheets integration settings.");
  return { client_id, client_secret };
}
export function googleSheetId(url: string) {
  const parsed = new URL(url);
  const id = /^\/spreadsheets\/d\/([A-Za-z0-9_-]+)(?:\/|$)/.exec(parsed.pathname)?.[1];
  if (parsed.origin !== "https://docs.google.com" || !id)
    throw new Error("Paste a Google Sheets document link.");
  return id;
}
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
function key() {
  const s = process.env["CLOUDHIKE_PRIMARY_IDENTITY_KEY"];
  if (!s || !/^[0-9a-f]{64}$/i.test(s)) throw new Error("Server encryption is unavailable");
  return Buffer.from(s, "hex");
}
function seal(token: string, binding: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(binding));
  return {
    iv: iv.toString("base64"),
    data: Buffer.concat([cipher.update(token, "utf8"), cipher.final()]).toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}
function open(e: ReturnType<typeof seal>, binding: string) {
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(e.iv, "base64"));
  d.setAAD(Buffer.from(binding));
  d.setAuthTag(Buffer.from(e.tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(e.data, "base64")), d.final()]).toString("utf8");
}
export async function connectSheet(ctx: BulkContext, pid: string, branch: string) {
  const { client_id } = credentials(),
    state = randomBytes(32).toString("base64url");
  await bulkTx(ctx, async (tx) => {
    await authorizeBulk(tx, pid, branch);
    await tx`insert into public.bulk_import_google_states(state_hash,user_id,pharmacy_id,branch_id,expires_at) values(${hash(state)},${ctx.actor.id}::uuid,${pid}::uuid,${branch}::uuid,now()+interval '10 minutes')`;
  });
  return (
    "https://accounts.google.com/o/oauth2/v2/auth?" +
    new URLSearchParams({
      client_id,
      redirect_uri: callback(),
      response_type: "code",
      scope,
      access_type: "offline",
      prompt: "consent",
      state,
    })
  );
}
async function token(params: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ ...credentials(), ...params }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error("Google authorization expired. Reconnect your Google account.");
  return (await res.json()) as { refresh_token?: string; access_token: string; scope?: string };
}
export async function finishSheetConnection(ctx: BulkContext, state: string, code: string) {
  const claim = await bulkTx(ctx, async (tx) => {
    const [row] =
      await tx`update public.bulk_import_google_states set consumed_at=now() where state_hash=${hash(state)} and user_id=${ctx.actor.id}::uuid and consumed_at is null and expires_at>now() returning pharmacy_id,branch_id`;
    if (!row) throw new Error("Google connection expired.");
    await authorizeBulk(tx, String(row["pharmacy_id"]), String(row["branch_id"]));
    return String(row["pharmacy_id"]);
  });
  const t = await token({ code, grant_type: "authorization_code", redirect_uri: callback() });
  if (!t.refresh_token || !t.scope?.split(" ").includes(scope))
    throw new Error("Google did not grant read-only Sheets access.");
  const envelope = seal(t.refresh_token, claim + ":" + ctx.actor.id);
  await bulkTx(ctx, async (tx) => {
    await tx`insert into public.bulk_import_google_connections(pharmacy_id,user_id,token_envelope,scopes) values(${claim}::uuid,${ctx.actor.id}::uuid,${JSON.stringify(envelope)}::text::jsonb,ARRAY[${scope}]) on conflict(pharmacy_id,user_id) do update set token_envelope=excluded.token_envelope,revision=bulk_import_google_connections.revision+1,updated_at=now()`;
  });
  return claim;
}
async function bounded(res: Response) {
  if (!res.ok || !res.body)
    throw new Error(
      "Google could not read this sheet. Connect your Google account for a private sheet.",
    );
  const reader = res.body.getReader(),
    parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > BULK_LIMITS.bytes) {
      await reader.cancel();
      throw new Error("Google Sheet exceeds 20 MB.");
    }
    parts.push(value);
  }
  return Buffer.concat(parts);
}
export async function readGoogleSheet(ctx: BulkContext, pid: string, branch: string, url: string) {
  const id = googleSheetId(url);
  const auth = await bulkTx(ctx, async (tx) => {
    await authorizeBulk(tx, pid, branch);
    const [con] =
      await tx`select token_envelope from public.bulk_import_google_connections where pharmacy_id=${pid}::uuid and user_id=${ctx.actor.id}::uuid`;
    return con?.["token_envelope"] as ReturnType<typeof seal> | undefined;
  });
  if (!auth) {
    // Public export redirects only to Google's document download servers.
    let address = "https://docs.google.com/spreadsheets/d/" + id + "/export?format=xlsx";
    for (let i = 0; i < 4; i++) {
      const res = await fetch(address, { redirect: "manual", signal: AbortSignal.timeout(30000) });
      if (res.status >= 300 && res.status < 400) {
        const next = new URL(res.headers.get("location") ?? "", address);
        if (
          next.protocol !== "https:" ||
          !(next.hostname === "docs.google.com" || next.hostname.endsWith(".googleusercontent.com"))
        )
          throw new Error("Connect Google Sheets to read a private workbook.");
        address = next.href;
        continue;
      }
      const bytes = await bounded(res);
      const { scanBulkFile, parseBulkFile } = await import("./bulk-import-parse.server");
      await scanBulkFile(bytes);
      return (
        await parseBulkFile(bytes, "Google Sheet.xlsx", async () => {
          throw new Error("Unexpected image");
        })
      ).sheets;
    }
    throw new Error("Google download redirected too many times.");
  }
  const access = await token({
    grant_type: "refresh_token",
    refresh_token: open(auth, pid + ":" + ctx.actor.id),
  });
  const get = async (endpoint: string) =>
    JSON.parse(
      (
        await bounded(
          await fetch("https://sheets.googleapis.com/v4/spreadsheets/" + id + endpoint, {
            headers: { authorization: "Bearer " + access.access_token },
            redirect: "error",
            signal: AbortSignal.timeout(30000),
          }),
        )
      ).toString("utf8"),
    );
  const book = (await get("?fields=sheets(properties(title))")) as {
    sheets: { properties: { title: string } }[];
  };
  if (book.sheets.length > 50) throw new Error("Import at most 50 worksheets.");
  const result = [];
  let total = 0;
  for (const tab of book.sheets) {
    const title = tab.properties.title;
    const data = (await get(
      "/values/" +
        encodeURIComponent("'" + title.replaceAll("'", "''") + "'") +
        "?valueRenderOption=FORMATTED_VALUE",
    )) as { values?: string[][] };
    if (!data.values?.length) continue;
    const sheet = bulkSheetFromGrid(title, data.values);
    total += sheet.rows.length;
    if (total > 5000) throw new Error("Import at most 5,000 rows.");
    result.push(sheet);
  }
  return result;
}
