import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/cloudhike-auth/google-callback")({
  server: {
    handlers: {
      GET: async ({ request }) =>
        (await import("@/lib/primary-auth-handler.server")).handlePrimaryAuth(request),
    },
  },
});
