import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/imports/progress")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { nativeRequestIdentity } = await import("@/lib/cloudhike-server-client.server");
        const { bulkTx, ownBulkJob } = await import("@/lib/bulk-import-context.server");
        const id = new URL(request.url).searchParams.get("id") ?? "";
        if (!/^[a-f0-9-]{36}$/i.test(id)) return new Response("Invalid import", { status: 400 });
        const ctx = await nativeRequestIdentity(request);
        await bulkTx(ctx, (tx) => ownBulkJob(tx, id), true);
        let stopped = false;
        const stream = new ReadableStream({
          async start(controller) {
            const end = Date.now() + 24000;
            try {
              while (!stopped && !request.signal.aborted && Date.now() < end) {
                const job = await bulkTx(ctx, (tx) => ownBulkJob(tx, id), true);
                if (stopped) break;
                controller.enqueue(
                  new TextEncoder().encode(
                    "data: " +
                      JSON.stringify({
                        step: job.step,
                        progress: job.progress,
                        status: job.status,
                      }) +
                      "\n\n",
                  ),
                );
                if (
                  ["failed", "committed", "undone"].includes(job.status) ||
                  (job.status === "review" && job.step === 4 && !job.lease_until)
                )
                  break;
                await new Promise((r) => setTimeout(r, 1200));
              }
            } finally {
              if (!stopped) controller.close();
            }
          },
          cancel() {
            stopped = true;
          },
        });
        return new Response(stream, {
          headers: { "content-type": "text/event-stream", "cache-control": "private, no-store" },
        });
      },
    },
  },
});
