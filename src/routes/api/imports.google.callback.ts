import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/imports/google/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        try {
          const { bulkContext } = await import("@/lib/bulk-import-context.server");
          const { finishSheetConnection } = await import("@/lib/bulk-import-google.server");
          const pid = await finishSheetConnection(
            await bulkContext(),
            url.searchParams.get("state") ?? "",
            url.searchParams.get("code") ?? "",
          );
          return Response.redirect(
            new URL(
              "/pharmacy?id=" +
                pid +
                "#imports/connected/" +
                encodeURIComponent(url.searchParams.get("state") ?? ""),
              url.origin,
            ),
            303,
          );
        } catch {
          return new Response(
            "Google Sheets connection could not be completed. Return to Bulk import and reconnect.",
            { status: 400, headers: { "cache-control": "no-store" } },
          );
        }
      },
    },
  },
});
