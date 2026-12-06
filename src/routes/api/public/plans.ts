import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/plans")({
  server: {
    handlers: {
      GET: async ({ request }) =>
        (await import("@/lib/public-plans.server")).handlePublicPlans(request),
    },
  },
});
