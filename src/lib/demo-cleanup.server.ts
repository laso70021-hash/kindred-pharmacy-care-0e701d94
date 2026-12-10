import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { nativeRequestIdentity } from "./cloudhike-server-client.server";
import type { CloudHikeClient } from "./cloudhike-client.types";

/** A durable, server-owned manifest is the only source of removable object keys. */
export async function cleanupDemoFiles(client: CloudHikeClient, job: string) {
  const { data, error } = await client.rpc("admin_demo_cleanup_files", { _job: job });
  if (error) throw new Error(error.message);
  const files = data as { id: string; bucket: string; path: string; object_key: string | null }[];
  if (!files.length) return { pending_files: 0 };
  const { runtime } = await nativeRequestIdentity();
  let s3: S3Client | undefined;
  let bucket: string | undefined;
  const storage = () => {
    if (s3) return s3;
    const prefix =
      process.env["CLOUDHIKE_AUTH_DEVELOPMENT"] === "1" ? "CLOUDHIKE_DEV_S3_" : "CLOUDHIKE_S3_";
    const value = (name: string) => {
      const result = process.env[prefix + name];
      if (!result) throw new Error("Private storage cleanup is not configured");
      return result;
    };
    bucket = value("BUCKET");
    s3 = new S3Client({
      endpoint: value("ENDPOINT"),
      region: value("REGION"),
      forcePathStyle: true,
      credentials: {
        accessKeyId: value("ACCESS_KEY_ID"),
        secretAccessKey: value("SECRET_ACCESS_KEY"),
      },
    });
    return s3;
  };
  let remaining = files.length;
  try {
    for (const file of files) {
      await runtime.db.begin(async (tx) => {
        const [current] =
          await tx`select completed_at,object_key from afyadawa_private.demo_cleanup_files where id=${file.id} and job_id=${job} for update`;
        if (!current) throw new Error("Cleanup manifest unavailable");
        if (current["completed_at"]) return;
        const links =
          await tx`select bucket,path,object_key from afyadawa_primary.file_links where (bucket=${file.bucket} and path=${file.path}) or object_key=${file.object_key} for update`;
        if (
          links.some(
            (l) =>
              l["bucket"] !== file.bucket ||
              l["path"] !== file.path ||
              l["object_key"] !== file.object_key,
          )
        )
          throw new Error("A private file changed or is shared outside this cleanup");
        if (file.object_key) {
          const client = storage();
          await client.send(new DeleteObjectCommand({ Bucket: bucket!, Key: file.object_key }));
        }
        await tx`select afyadawa_private.finish_demo_cleanup_file(${job}::uuid,${file.id}::uuid)`;
      });
      remaining--;
    }
    return { pending_files: 0 };
  } catch {
    return {
      pending_files: remaining,
      cleanup_error:
        "Business records were deleted. Private files still need cleanup; use Retry file cleanup.",
    };
  } finally {
    s3?.destroy();
  }
}
