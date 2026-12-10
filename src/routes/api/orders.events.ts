import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/orders/events")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const { nativeRequestIdentity } = await import("@/lib/cloudhike-server-client.server");
          const { orderPushResponse } = await import("@/lib/order-push.server");
          return await orderPushResponse(request, await nativeRequestIdentity(request));
        } catch {
          return new Response("Authentication required", { status: 401 });
        }
      },
    },
  },
});
