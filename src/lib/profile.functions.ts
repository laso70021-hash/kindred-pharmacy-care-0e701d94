import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCloudHikeAuth } from "@/lib/cloudhike-auth-middleware";

export const updateOwnProfile = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((v: unknown) =>
    z
      .object({ full_name: z.string().trim().min(1).max(120), phone: z.string().trim().max(30) })
      .strict()
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.cloudhike
      .from("profiles")
      .update(data)
      .eq("id", context.userId)
      .select("id")
      .single();
    if (error) throw new Error("Could not save your profile. Please reconnect and try again.");
    return { ok: true };
  });
