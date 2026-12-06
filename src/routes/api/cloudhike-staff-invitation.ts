import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/cloudhike-staff-invitation")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const headers = {
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
          "X-Content-Type-Options": "nosniff",
        };
        try {
          const { readBody } = await import("@/lib/primary-auth-handler.server"),
            { primaryRuntime } = await import("@/lib/primary-runtime.server"),
            { sessionHash } = await import("@/lib/primary-session.server");
          const body = await readBody(request),
            runtime = primaryRuntime(request);
          if (!(await runtime.isActive()))
            return Response.json(
              { error: "Employee invitations are not available." },
              { status: 503, headers },
            );
          const token = body["token"];
          if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
            return Response.json({ error: "Invalid invitation link." }, { status: 400, headers });
          const [limit] =
            await runtime.db`insert into afyadawa_primary.login_limits(key_hash,window_start,attempts) values(${sessionHash("staff-invitation-endpoint")},clock_timestamp(),1) on conflict(key_hash) do update set window_start=case when afyadawa_primary.login_limits.window_start<clock_timestamp()-interval '15 minutes' then clock_timestamp() else afyadawa_primary.login_limits.window_start end,attempts=case when afyadawa_primary.login_limits.window_start<clock_timestamp()-interval '15 minutes' then 1 else afyadawa_primary.login_limits.attempts+1 end returning attempts`;
          if (Number(limit?.["attempts"]) > 100)
            return Response.json(
              { error: "Too many invitation requests. Try again later." },
              { status: 429, headers },
            );
          const service = runtime.staffInvitations();
          const information = await service.inspect(token);
          if (body["action"] === "inspect") return Response.json(information, { headers });
          if (body["action"] !== "accept" || typeof body["password"] !== "string")
            return Response.json({ error: "Invalid invitation action." }, { status: 400, headers });
          return Response.json(await service.accept(token, body["password"]), { headers });
        } catch (e) {
          return Response.json(
            { error: e instanceof Error ? e.message : "Invitation could not be processed." },
            { status: 400, headers },
          );
        }
      },
    },
  },
});
