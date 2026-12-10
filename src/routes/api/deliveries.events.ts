import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/deliveries/events")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const { deliveryPushResponse } = await import("@/lib/delivery-tracking-push.server");
          return await deliveryPushResponse(request);
        } catch {
          return new Response("Tracking connection unavailable", { status: 503 });
        }
      },
    },
  },
});
