import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/cloudhike-auth")({
  server: {
    handlers: {
      GET: async ({ request }) =>
        (await import("@/lib/primary-auth-handler.server")).handlePrimaryAuth(request),
      POST: async ({ request }) =>
        (await import("@/lib/primary-auth-handler.server")).handlePrimaryAuth(request),
    },
  },
});
