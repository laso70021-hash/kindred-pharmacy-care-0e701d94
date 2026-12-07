import { getRequest } from "@tanstack/react-start/server";
import type { CloudHikeClient } from "@/lib/cloudhike-client.types";
import type { Database } from "@/lib/cloudhike-database.types";
import { createCloudhikeDataClient } from "./cloudhike-query-client";
import { primaryRuntime } from "./primary-runtime.server";
import { primarySessionToken } from "./primary-auth-handler.server";
import { executeCloudQuery } from "./cloudhike-query.server";
import { nativeStorage } from "./cloudhike-storage.server";
import { nativeWorkerIdentity } from "./cloudhike-worker.server";

export async function nativeRequestIdentity(request?: Request) {
  const worker = nativeWorkerIdentity();
  if (worker) return worker;
  request ??= getRequest();
  const runtime = primaryRuntime(request);
  const actor = await runtime.sessions.authenticate(primarySessionToken(request));
  return { runtime, actor };
}
export function createNativeServerClient(trustedService = false): CloudHikeClient<Database> {
  const client = createCloudhikeDataClient(async (input) => {
    try {
      const { runtime, actor } = await nativeRequestIdentity();
      return await executeCloudQuery(runtime.db, actor, input, trustedService);
    } catch (error) {
      const e = error as { message?: string; code?: string };
      return {
        data: null,
        error: {
          message: e.message ?? "Native backend operation failed",
          code: e.code ?? "NATIVE_SERVER_ERROR",
        },
      };
    }
  });
  const storage = {
    from: (bucket: string) => ({
      upload: async (
        path: string,
        body: Blob | Uint8Array | ArrayBuffer,
        options?: { contentType?: string; upsert?: boolean },
      ) => {
        const { runtime, actor } = await nativeRequestIdentity();
        return nativeStorage(runtime.db, actor, trustedService)
          .from(bucket)
          .upload(path, body, options);
      },
      createSignedUrl: async (path: string, seconds: number) => {
        const { runtime, actor } = await nativeRequestIdentity();
        return nativeStorage(runtime.db, actor, trustedService)
          .from(bucket)
          .createSignedUrl(path, seconds);
      },
    }),
  };
  return {
    ...client,
    auth: {
      async getUser() {
        try {
          const { actor } = await nativeRequestIdentity();
          return { data: { user: { id: actor.id, email: actor.email } }, error: null };
        } catch (error) {
          return { data: { user: null }, error };
        }
      },
      admin: {
        async createUser() {
          return { data: { user: null }, error: new Error("Invite staff by email so they can verify their address and choose a password.") };
        },
        async updateUserById(id: string, values: { password: string }) {
          try {
            if (!trustedService) throw new Error("Trusted account operation required");
            const { runtime, actor } = await nativeRequestIdentity();
            const user = await runtime.accounts.updatePassword(actor, id, values.password, id !== actor.id);
            return { data: { user }, error: null };
          } catch (error) { return { data: { user: null }, error }; }
        },
        async generateLink(input: { email: string; options?: { redirectTo?: string } }) {
          try {
            if (!trustedService) throw new Error("Trusted account operation required");
            const { runtime, actor } = await nativeRequestIdentity();
            const data = await runtime.accounts.invitation(actor, input.email, input.options?.redirectTo ?? "");
            return { data, error: null };
          } catch (error) { return { data: null, error: error instanceof Error && /already has an account/.test(error.message) ? {message:error.message,code:"email_exists"} : error }; }
        },
        async deleteUser(id: string) {
          try {
            if (!trustedService) throw new Error("Trusted account operation required");
            const { runtime, actor } = await nativeRequestIdentity();
            await runtime.accounts.deleteAccount(actor, id);
            return { data: { user: null }, error: null };
          } catch (error) { return { data: { user: null }, error }; }
        },
        async getUserById(id: string) {
          const { runtime, actor } = await nativeRequestIdentity();
          const allowed = (trustedService && !!nativeWorkerIdentity()) || id === actor.id || (await client.rpc("is_platform_admin")).data === true;
          if (!allowed) return { data: { user: null }, error: new Error("Account access denied") };
          const [u] =
            await runtime.db`SELECT id,email,email_confirmed_at FROM auth.users WHERE id=${id}`;
          return { data: { user: u ?? null }, error: null };
        },
      },
    },
    storage,
  } as unknown as CloudHikeClient<Database>;
}
// Used only by the existing trusted server handlers, whose original scope and
// field allowlists remain in place. It is never exposed as a browser endpoint.
export const cloudhikeAdmin = createNativeServerClient(true);
