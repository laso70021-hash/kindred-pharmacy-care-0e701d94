import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCloudHikeAuth } from "./cloudhike-auth-middleware";
const ids = z.array(z.string().uuid()).min(1).max(100);
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({
    action: z.literal("mark"),
    id: z.string().uuid(),
    demo: z.boolean(),
    confirmation: z.string().min(1).max(500),
  }),
  z.object({ action: z.literal("preview"), ids }),
  z.object({
    action: z.literal("delete"),
    ids,
    hash: z.string().regex(/^[a-f0-9]{32}$/),
    confirmation: z.literal("DELETE DEMOS"),
    request: z.string().uuid(),
  }),
  z.object({ action: z.literal("cleanup"), job: z.string().uuid() }),
]);
export const manageDemoBusinesses = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((v: unknown) => input.parse(v))
  .handler(async ({ data, context }) => {
    const { data: admin, error } = await context.cloudhike.rpc("is_platform_admin");
    if (error || !admin) throw new Error("Platform administrator required");
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const r = await context.cloudhike.rpc(name, args);
      if (r.error) throw new Error(r.error.message);
      return r.data;
    };
    if (data.action === "list") return await call("admin_demo_registry");
    if (data.action === "mark") {
      await call("admin_demo_mark", {
        _pharmacy: data.id,
        _demo: data.demo,
        _confirmation: data.confirmation,
      });
      return { ok: true };
    }
    if (data.action === "preview") return await call("admin_demo_preview", { _ids: data.ids });
    const { cleanupDemoFiles } = await import("./demo-cleanup.server");
    if (data.action === "cleanup")
      return {
        job_id: data.job,
        deleted: true,
        ...(await cleanupDemoFiles(context.cloudhike, data.job)),
      };
    const job = String(
      await call("admin_demo_delete", {
        _ids: data.ids,
        _hash: data.hash,
        _confirmation: data.confirmation,
        _request: data.request,
      }),
    );
    try {
      return { job_id: job, deleted: true, ...(await cleanupDemoFiles(context.cloudhike, job)) };
    } catch {
      return {
        job_id: job,
        deleted: true,
        pending_files: -1,
        cleanup_error: "Business records were deleted. Retry private file cleanup to finish.",
      };
    }
  });
