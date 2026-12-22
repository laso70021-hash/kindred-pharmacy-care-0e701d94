import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/cloudhike-workspace")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const headers = { "Cache-Control": "no-store" };
        let operation = "workspace";
        let requestId = "";
        try {
          if (
            request.headers.get("origin") !== new URL(request.url).origin ||
            !request.headers.get("content-type")?.startsWith("application/json")
          )
            return Response.json(
              { data: null, error: { message: "Same-origin JSON required", code: "42501" } },
              { status: 403, headers },
            );
          const reader = request.body?.getReader();
          if (!reader) throw new Error("Body required");
          let bytes = 0;
          const chunks: Uint8Array[] = [];
          for (;;) {
            const p = await reader.read();
            if (p.done) break;
            bytes += p.value.length;
            if (bytes > 16 * 1024 * 1024) {
              await reader.cancel();
              return Response.json(
                { error: { message: "Import request too large" } },
                { status: 413, headers },
              );
            }
            chunks.push(p.value);
          }
          const input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          if (typeof input.name === "string" && /^[a-z_]+$/.test(input.name)) operation = input.name;
          if (typeof input.requestId === "string" && /^[a-f0-9-]{36}$/i.test(input.requestId)) requestId = input.requestId;
          const [{ primaryRuntime }, { primarySessionToken }, { executeCloudQuery }] =
            await Promise.all([
              import("@/lib/primary-runtime.server"),
              import("@/lib/primary-auth-handler.server"),
              import("@/lib/cloudhike-query.server"),
            ]);
          const runtime = primaryRuntime(request);
          if (input.kind === "rpc" && input.name === "get_public_delivery_tracking") {
            if (!await runtime.isActive() || !input.args || Object.keys(input.args).length !== 1 || !/^[a-f0-9-]{36}$/i.test(input.args._job ?? "")) throw new Error("Invalid tracking link");
            const data = await runtime.db.begin(async tx => {
              await tx`select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','anon',true),set_config('afyadawa.rpc_definer','off',true)`;
              const [row] = await tx`select public.get_public_delivery_tracking(${input.args._job}::uuid) data`;
              return row?.['data'] ?? null;
            });
            return Response.json({ data, error: null }, { headers });
          }
          const actor = await runtime.sessions.authenticate(
              primarySessionToken(request),
              request.headers.get("x-afyadawa-csrf") ?? "",
            );
          const [gate] =
            await runtime.db`SELECT operational_ready FROM afyadawa_primary.workspace_state WHERE singleton`;
          if (!gate?.["operational_ready"])
            throw new Error("Native workspace has not passed restore checks");
          if (input.kind === "presence") {
            if (!/^[a-f0-9-]{36}$/i.test(input.buyer ?? "") || !/^[a-f0-9-]{36}$/i.test(input.supplier ?? "") || !['buyer','supplier'].includes(input.side)) throw new Error("Invalid conversation");
            const data = await runtime.db.begin(async tx => {
              await tx`select set_config('request.jwt.claim.sub',${actor.id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
              const [row] = await tx`select afyadawa_private.chat_heartbeat(${input.buyer}::uuid,${input.supplier}::uuid,${input.side},${input.leave === true}) online`;
              return row?.['online'] === true;
            });
            return Response.json({data,error:null},{headers});
          }
          if (input.kind === "storage") {
            const { nativeStorage } = await import("@/lib/cloudhike-storage.server");
            if (typeof input.bucket !== "string" || typeof input.action !== "string")
              throw new Error("Invalid storage operation");
            const store = nativeStorage(runtime.db, actor).from(input.bucket);
            let result;
            if (input.action === "remove" && Array.isArray(input.paths) && input.paths.every((p:unknown)=>typeof p==='string'))
              result = await store.remove(input.paths);
            else if (input.action === "sign" && typeof input.path === "string")
              result = await store.createSignedUrl(input.path, Number(input.seconds) || 600);
            else if (
              input.action === "signMany" &&
              Array.isArray(input.paths) &&
              input.paths.every((p: unknown) => typeof p === "string")
            )
              result = await store.createSignedUrls(input.paths, Number(input.seconds) || 600);
            else if (
              input.action === "upload" &&
              typeof input.path === "string" &&
              typeof input.base64 === "string"
            )
              result = await store.upload(input.path, Buffer.from(input.base64, "base64"), {
                contentType: typeof input.contentType === "string" ? input.contentType : undefined,
                upsert: input.upsert === true,
              });
            else throw new Error("Unsupported storage operation");
            return Response.json(
              { ...result, error: result.error ? { message: result.error.message } : null },
              { headers },
            );
          }
          const result = await executeCloudQuery(runtime.db, actor, input);
          // Registrations sent from My Account do not pass through signup.
          if (input.kind === "rpc" && input.name === "submit_registration" && !result.error) {
            const [{ notifyAdminsOfRegistration }, { sendAppEmail }] = await Promise.all([
              import("@/lib/registration-notice.server"),
              import("@/lib/cloudhike-email.server"),
            ]);
            await notifyAdminsOfRegistration(runtime.db, sendAppEmail, runtime.origin, actor.id);
          }
          return Response.json(result, { headers });
        } catch (error) {
          const e = error as { code?: string; status?: number; message?: string; routine?: string; table_name?: string; column_name?: string; constraint_name?: string };
          const reference = requestId || crypto.randomUUID();
          console.error(JSON.stringify({ type: "workspace-query-failed", operation, reference,
            code: e.code ?? "NATIVE_QUERY_FAILED", routine: e.routine,
            table: e.table_name, column: e.column_name, constraint: e.constraint_name }));
          const known = ["42501", "23505", "23503", "23514", "P0001", "PST01", "22P02"].includes(
            e.code ?? "",
          );
          return Response.json(
            {
              data: null,
              error: {
                message: known
                  ? e.message
                  : e.status
                    ? e.message
                    : e.code === "57014"
                      ? operation === "enterprise_import_preview"
                        ? "Validation did not finish in time. Your stock has not changed. Please try again."
                        : "The operation timed out and was rolled back. Please try again."
                      : "The operation could not be confirmed. Please try again or contact support with the reference.",
                code: e.code ?? "NATIVE_QUERY_FAILED",
                reference,
              },
            },
            { status: e.status ?? (known ? 400 : 503), headers },
          );
        }
      },
    },
  },
});
