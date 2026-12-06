import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash } from "node:crypto";
import type postgres from "postgres";
import type { PrimaryActor } from "./primary-session.server";
import { executeCloudQuery } from "./cloudhike-query.server";
import { randomUUID } from "node:crypto";
const buckets = new Set([
  "product-images",
  "payment-receipts",
  "covlo-documents",
  "document-imports",
  "order-attachments",
]);
export function nativeStorage(db: postgres.Sql, actor: PrimaryActor, trusted = false) {
  const prefix =
    process.env["CLOUDHIKE_AUTH_DEVELOPMENT"] === "1" ? "CLOUDHIKE_DEV_S3_" : "CLOUDHIKE_S3_";
  const setting = (name: string) => {
    const s = process.env[prefix + name];
    if (!s) throw new Error("Native private storage is not configured");
    return s;
  };
  const s3 = new S3Client({
      endpoint: setting("ENDPOINT"),
      region: setting("REGION"),
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId: setting("ACCESS_KEY_ID"),
        secretAccessKey: setting("SECRET_ACCESS_KEY"),
      },
    }),
    Bucket = setting("BUCKET");
  async function allow(
    bucket: string,
    path: string,
    write = false,
    checks?: Map<string, Promise<boolean>>,
  ) {
    if (
      !buckets.has(bucket) ||
      path.length > 1024 ||
      /[\x00-\x1f\x7f\\]/.test(path) ||
      path.split("/").some((s) => !s || s === "." || s === "..")
    )
      throw new Error("Invalid private object path");
    if (trusted) return;
    const root = path.split("/")[0]!;
    const rpc = async (name: string, args: Record<string, unknown> = {}) => {
      const key = JSON.stringify({ name, args });
      const pending = checks?.get(key);
      if (pending) return pending;
      const value = executeCloudQuery(db, actor, {
        kind: "rpc",
        name,
        args,
        requestId: randomUUID(),
      }).then((r) => r.data === true);
      checks?.set(key, value);
      return value;
    };
    const admin = await rpc("is_platform_admin");
    if (admin) return;
    if (bucket === "payment-receipts" && root === actor.id) return;
    if (
      bucket === "payment-receipts" &&
      !write &&
      (await rpc("can_read_order_payment_receipt", { _path: path }))
    )
      return;
    const permission =
      bucket === "product-images"
        ? write
          ? "products.edit"
          : "products.view"
        : write
          ? "documents.upload"
          : "documents.view";
    const allowed = await rpc(
      bucket === "product-images" ? "has_any_business_permission" : "has_business_permission",
      bucket === "product-images"
        ? { _pharmacy: root, _permission: permission, _write: write }
        : { _pharmacy: root, _branch: null, _permission: permission, _write: write },
    );
    if (
      !allowed &&
      bucket === "product-images" &&
      !write &&
      (await rpc("can_read_shipment_logo", { _path: path }))
    )
      return;
    if (!allowed)
      throw new Error("Your business or branch permissions do not allow access to this file");
  }
  return {
    from(bucket: string) {
      return {
        async remove(paths: string[]) {
          try {
            if (bucket !== "product-images" || !paths.length || paths.length > 20)
              throw new Error("Only temporary product images can be removed");
            for (const path of paths) {
              await allow(bucket, path, true);
              await db.begin(async (tx) => {
                const [link] =
                  await tx`select object_key,owner_id from afyadawa_primary.file_links where bucket=${bucket} and path=${path} for update`;
                if (!link) return;
                if (link["owner_id"] !== actor.id)
                  throw new Error("Only your own temporary uploads can be removed");
                await tx`select set_config('afyadawa.rpc_definer','on',true)`;
                const [used] =
                  await tx`select exists(select 1 from public.products where image_url=${path}) used`;
                if (used?.["used"]) throw new Error("This image is attached to a product");
                await s3.send(new DeleteObjectCommand({ Bucket, Key: link["object_key"] }));
                await tx`delete from afyadawa_primary.file_links where bucket=${bucket} and path=${path}`;
              });
            }
            return { data: paths.map((name) => ({ name })), error: null };
          } catch (error) {
            return {
              data: null,
              error: error instanceof Error ? error : new Error("Temporary image cleanup failed"),
            };
          }
        },
        async upload(
          path: string,
          body: Blob | Uint8Array | ArrayBuffer,
          options: { contentType?: string; upsert?: boolean } = {},
        ) {
          try {
            await allow(bucket, path, true);
            if (options.upsert)
              throw new Error("Upload a new version instead of overwriting an original document");
            const bytes =
              body instanceof Blob
                ? new Uint8Array(await body.arrayBuffer())
                : body instanceof ArrayBuffer
                  ? new Uint8Array(body)
                  : body;
            if (!bytes.byteLength || bytes.byteLength > 10 * 1024 * 1024)
              throw new Error("Choose a file up to 10 MB");
            const key = "native/" + bucket + "/" + path;
            await s3.send(
              new PutObjectCommand({
                Bucket,
                Key: key,
                Body: bytes,
                ContentType: options.contentType ?? "application/octet-stream",
                IfNoneMatch: "*",
              }),
            );
            try {
              await db`INSERT INTO afyadawa_primary.file_links(bucket,path,object_key,owner_id,sha256,size) VALUES(${bucket},${path},${key},${actor.id},${createHash("sha256").update(bytes).digest("hex")},${bytes.byteLength})`;
            } catch (error) {
              await s3.send(new DeleteObjectCommand({ Bucket, Key: key }));
              throw error;
            }
            return { data: { path }, error: null };
          } catch (error) {
            return {
              data: null,
              error: error instanceof Error ? error : new Error("Private upload failed"),
            };
          }
        },
        async createSignedUrl(path: string, seconds: number) {
          try {
            await allow(bucket, path);
            const [link] =
              await db`SELECT object_key FROM afyadawa_primary.file_links WHERE bucket=${bucket} AND path=${path}`;
            if (!link) throw new Error("This private file has not been copied to this backend");
            return {
              data: {
                path,
                signedUrl: await getSignedUrl(
                  s3,
                  new GetObjectCommand({ Bucket, Key: link["object_key"] }),
                  { expiresIn: Math.max(1, Math.min(3600, seconds)) },
                ),
              },
              error: null,
            };
          } catch (error) {
            return {
              data: null,
              error: error instanceof Error ? error : new Error("Private download failed"),
            };
          }
        },
        async createSignedUrls(paths: string[], seconds: number) {
          if (paths.length > 200) throw new Error("Request at most 200 file links");
          // Request-local permission reuse only; path-specific exceptions remain path-specific.
          const checks = new Map<string, Promise<boolean>>();
          const authorized = await Promise.all(
            paths.map(async (path) => {
              try {
                await allow(bucket, path, false, checks);
                return { path, error: null };
              } catch (error) {
                return {
                  path,
                  error: error instanceof Error ? error.message : "Private download denied",
                };
              }
            }),
          );
          const permitted = [...new Set(authorized.filter((r) => !r.error).map((r) => r.path))];
          const links = permitted.length
            ? await db`SELECT path,object_key FROM afyadawa_primary.file_links WHERE bucket=${bucket} AND path IN ${db(permitted)}`
            : [];
          const byPath = new Map(links.map((link) => [link["path"], link["object_key"]]));
          const results = await Promise.all(
            authorized.map(async ({ path, error }) => {
              if (error) return { path, signedUrl: null, error };
              const key = byPath.get(path);
              if (!key)
                return {
                  path,
                  signedUrl: null,
                  error: "This private file has not been copied to this backend",
                };
              try {
                return {
                  path,
                  signedUrl: await getSignedUrl(s3, new GetObjectCommand({ Bucket, Key: key }), {
                    expiresIn: Math.max(1, Math.min(3600, seconds)),
                  }),
                };
              } catch {
                return { path, signedUrl: null, error: "Private download failed" };
              }
            }),
          );
          return { data: results, error: null };
        },
      };
    },
  };
}
