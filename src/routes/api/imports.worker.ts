import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/imports/worker")({
  server: {
    handlers: {
      POST: async ({ request }) =>
        (await import("@/lib/bulk-import-jobs.server")).importDelivery(request),
    },
  },
});
