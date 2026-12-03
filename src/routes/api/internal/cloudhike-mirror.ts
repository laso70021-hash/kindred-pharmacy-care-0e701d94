import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/internal/cloudhike-mirror")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authorizeMirror, syncCloudhikeMirror } =
          await import("@/lib/cloudhike-mirror.server");
        if (!authorizeMirror(request)) return new Response("Unauthorized", { status: 401 });
        try {
          return Response.json(
            await syncCloudhikeMirror({
              full: new URL(request.url).searchParams.get("full") === "1",
            }),
          );
        } catch {
          return Response.json(
            { error: "Mirror sync failed. The previous completed copy is retained." },
            { status: 503 },
          );
        }
      },
      GET: async ({ request }) => {
        const { authorizeMirror, mirrorStatus } = await import("@/lib/cloudhike-mirror.server");
        if (!authorizeMirror(request)) return new Response("Unauthorized", { status: 401 });
        try {
          return Response.json(await mirrorStatus());
        } catch {
          return Response.json({ error: "Mirror status unavailable" }, { status: 503 });
        }
      },
    },
  },
});
