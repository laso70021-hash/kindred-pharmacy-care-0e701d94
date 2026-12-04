import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/continuity")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const headers = new Headers({
          "Cache-Control": "no-store",
          "Content-Type": "application/json",
        });
        try {
          if (
            request.headers.get("origin") !== new URL(request.url).origin ||
            !request.headers.get("content-type")?.startsWith("application/json")
          )
            return Response.json(
              { error: "Same-origin JSON request required" },
              { status: 403, headers },
            );
          const reader = request.body?.getReader();
          if (!reader)
            return Response.json({ error: "Request body required" }, { status: 400, headers });
          let bytes = 0;
          const chunks: Uint8Array[] = [];
          for (;;) {
            const part = await reader.read();
            if (part.done) break;
            bytes += part.value.length;
            if (bytes > 100_000) {
              await reader.cancel();
              return Response.json({ error: "Request is too large" }, { status: 413, headers });
            }
            chunks.push(part.value);
          }
          const body = JSON.parse(
            new TextDecoder().decode(Uint8Array.from(chunks.flatMap((c) => Array.from(c)))),
          ) as Record<string, unknown>;
          const service = await import("@/lib/continuity.server");
          if (body["action"] === "login") {
            const { token, ...result } = await service.continuityLogin(
              String(body["email"] ?? ""),
              String(body["password"] ?? ""),
            );
            // A healthy primary login must clear a previous account's standby cookie.
            headers.set("Set-Cookie", service.cookieHeader(token ?? "", request, !token));
            return Response.json(result, { headers });
          }
          if (body["action"] === "logout") {
            headers.set("Set-Cookie", service.cookieHeader("", request, true));
            await service.logoutContinuity(request, body["scope"] === "global");
            return Response.json({ signedOut: true }, { headers });
          }
          const user = await service.authenticateContinuity(request);
          if (body["expectedUserId"] !== undefined && body["expectedUserId"] !== user.id)
            throw new service.ContinuityError("Sign back into the original account.", 403, "42501");
          if (body["action"] === "bootstrap") {
            const { token, ...result } = await service.bootstrapContinuity(
              user,
              typeof body["branchId"] === "string" ? body["branchId"] : undefined,
              body["activate"] === true,
            );
            if (token) headers.set("Set-Cookie", service.cookieHeader(token, request));
            return Response.json(result, { headers });
          }
          if (body["action"] === "status")
            return Response.json(await service.continuityStatus(), { headers });
          if (body["action"] === "catalogue")
            return Response.json(
              await service.continuityCatalogue(
                user,
                typeof body["branchId"] === "string" ? body["branchId"] : undefined,
              ),
              { headers },
            );
          if (body["action"] === "sale")
            return Response.json(await service.routeContinuitySale(user, body["sale"]), {
              headers,
            });
          if (body["action"] === "recover")
            return Response.json(await service.recoverContinuity(), { headers });
          if (body["action"] === "close-shift") {
            if (body["shiftId"] !== undefined && !/^[a-f0-9-]{36}$/i.test(String(body["shiftId"])))
              return Response.json({ error: "Invalid shift" }, { status: 400, headers });
            return Response.json(
              await service.closeContinuityShift(user, body["shiftId"] as string | undefined),
              { headers },
            );
          }
          return Response.json({ error: "Unknown operation" }, { status: 400, headers });
        } catch (error) {
          const { ContinuityError } = await import("@/lib/continuity.server");
          if (error instanceof ContinuityError)
            return Response.json(
              { error: error.message, code: error.code },
              { status: error.status, headers },
            );
          if (error instanceof SyntaxError || (error as { name?: string })?.name === "ZodError")
            return Response.json(
              { error: "Check the submitted fields before trying again." },
              { status: 400, headers },
            );
          return Response.json(
            {
              error:
                "The continuity service could not complete this request. An existing sale keeps its original ID; do not create a replacement charge.",
            },
            { status: 503, headers },
          );
        }
      },
    },
  },
});
