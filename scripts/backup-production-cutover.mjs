import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { readFile, writeFile } from "node:fs/promises";
import { digest } from "./production-reconciliation.mjs";
const manifest = JSON.parse(await readFile("tmp/production-cutover-manifest.json.local", "utf8"));
const bytes = await readFile(manifest.path);
if (digest(bytes) !== manifest.backupSha256) throw Error("Backup checksum mismatch");
const client = new S3Client({
  endpoint: process.env.CLOUDHIKE_S3_ENDPOINT,
  region: process.env.CLOUDHIKE_S3_REGION,
  forcePathStyle: true,
  requestChecksumCalculation: "WHEN_REQUIRED",
  credentials: {
    accessKeyId: process.env.CLOUDHIKE_S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.CLOUDHIKE_S3_SECRET_ACCESS_KEY,
  },
});
const object = {
  Bucket: process.env.CLOUDHIKE_S3_BUCKET,
  Key: "native/backups/" + manifest.backupSha256 + ".json.gz",
};
try {
  try {
    await client.send(
      new PutObjectCommand({
        ...object,
        Body: bytes,
        ContentType: "application/gzip",
        IfNoneMatch: "*",
      }),
    );
  } catch (error) {
    if (error.$metadata?.httpStatusCode !== 412) throw error;
  }
  const url = await getSignedUrl(client, new GetObjectCommand(object), { expiresIn: 60 });
  const response = await fetch(url);
  if (
    !response.ok ||
    digest(new Uint8Array(await response.arrayBuffer())) !== manifest.backupSha256
  )
    throw Error("Private backup read-back failed");
  const unsigned = new URL(url);
  unsigned.search = "";
  const anonymous = await fetch(unsigned);
  if (![401, 403].includes(anonymous.status))
    throw Error("Production backup must deny anonymous reads");
  const report = {
    backupSha256: manifest.backupSha256,
    objectKey: object.Key,
    verified: true,
    signedReadVerified: true,
    anonymousStatus: anonymous.status,
  };
  await writeFile("tmp/production-remote-backup.json.local", JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      privateRemoteBackup: true,
      checksumVerified: true,
      anonymousStatus: anonymous.status,
    }),
  );
} finally {
  client.destroy();
}
