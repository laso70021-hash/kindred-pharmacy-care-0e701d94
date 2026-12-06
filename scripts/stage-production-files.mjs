import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { digest } from "./production-reconciliation.mjs";
const manifest = JSON.parse(await readFile("tmp/production-cutover-manifest.json.local", "utf8"));
const bytes = await readFile(manifest.path);
if (digest(bytes) !== manifest.backupSha256) throw Error("Verified cutover backup required");
const capture = JSON.parse(gunzipSync(bytes));
const client = (prefix) =>
  new S3Client({
    endpoint: process.env[prefix + "ENDPOINT"],
    region: process.env[prefix + "REGION"],
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: process.env[prefix + "ACCESS_KEY_ID"],
      secretAccessKey: process.env[prefix + "SECRET_ACCESS_KEY"],
    },
  });
const production = client("CLOUDHIKE_S3_"),
  operational = client("CLOUDHIKE_DEV_S3_");
const objects = new Map(
  (capture.mirrorStorage["supabase_mirror_storage.objects"] ?? []).map((o) => [o.id, o]),
);
const sources = new Map(
  capture.mirrorFiles.map((f) => [
    f.bucket + "/" + f.name,
    {
      bucket: f.bucket,
      path: f.name,
      object_key: f.object_key,
      sha256: f.sha256,
      size: Number(f.size),
      owner_id: objects.get(f.source_id)?.owner_id ?? objects.get(f.source_id)?.owner ?? null,
      source: "production",
    },
  ]),
);
for (const f of capture.fileLinks)
  sources.set(f.bucket + "/" + f.path, { ...f, size: Number(f.size), source: "operational" });
const links = [];
try {
  for (const f of sources.values()) {
    if (
      !f.path ||
      f.path.length > 1024 ||
      /[\x00-\x1f\x7f\\]/.test(f.path) ||
      f.path.split("/").some((s) => !s || s === "." || s === "..")
    )
      throw Error("Invalid private file path");
    const from = f.source === "production" ? production : operational;
    const sourceBucket =
      f.source === "production"
        ? process.env.CLOUDHIKE_S3_BUCKET
        : process.env.CLOUDHIKE_DEV_S3_BUCKET;
    const object = await from.send(
      new GetObjectCommand({ Bucket: sourceBucket, Key: f.object_key }),
    );
    const body = await object.Body.transformToByteArray();
    if (digest(body) !== f.sha256 || body.length !== f.size)
      throw Error("Private file source checksum mismatch");
    const targetKey =
      "native/cutover/" + manifest.backupSha256.slice(0, 20) + "/" + f.bucket + "/" + f.path;
    try {
      await production.send(
        new PutObjectCommand({
          Bucket: process.env.CLOUDHIKE_S3_BUCKET,
          Key: targetKey,
          Body: body,
          ContentType: object.ContentType ?? "application/octet-stream",
          IfNoneMatch: "*",
        }),
      );
    } catch (e) {
      if (e.$metadata?.httpStatusCode !== 412) throw e;
    }
    const target = await production.send(
      new GetObjectCommand({ Bucket: process.env.CLOUDHIKE_S3_BUCKET, Key: targetKey }),
    );
    if (digest(await target.Body.transformToByteArray()) !== f.sha256)
      throw Error("Production private file verification failed");
    links.push({
      bucket: f.bucket,
      path: f.path,
      object_key: targetKey,
      owner_id: f.owner_id,
      sha256: f.sha256,
      size: f.size,
    });
  }
  await writeFile(
    "tmp/production-verified-file-links.json.local",
    JSON.stringify({ backupSha256: manifest.backupSha256, verified: true, links }, null, 2),
  );
  console.log(
    JSON.stringify({
      privateFilesVerified: links.length,
      bytes: links.reduce((n, f) => n + f.size, 0),
      existingObjectsOverwritten: 0,
      sourceObjectsRemoved: 0,
    }),
  );
} finally {
  production.destroy();
  operational.destroy();
}
