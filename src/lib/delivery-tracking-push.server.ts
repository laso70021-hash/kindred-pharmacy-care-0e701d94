import { primaryRuntime } from "./primary-runtime.server";
export async function deliveryPushResponse(request: Request) {
  const url = new URL(request.url),
    job = url.searchParams.get("job") ?? "";
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(job))
    return new Response("Invalid shipment", { status: 400 });
  if (request.headers.get("origin") && request.headers.get("origin") !== url.origin)
    return new Response("Origin denied", { status: 403 });
  const runtime = primaryRuntime(request);
  if (!(await runtime.isActive())) return new Response("Tracking unavailable", { status: 503 });
  const exists = await runtime.db.begin(async (tx) => {
    await tx`select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','anon',true),set_config('afyadawa.rpc_definer','off',true)`;
    return (await tx`select public.get_public_delivery_tracking(${job}::uuid) data`)[0]?.["data"];
  });
  if (!exists) return new Response("Shipment unavailable", { status: 404 });
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let listener: { unlisten: () => Promise<void> } | undefined;
      let heartbeat: ReturnType<typeof setInterval> | undefined,
        expiry: ReturnType<typeof setTimeout> | undefined;
      const send = () => {
        if (!closed)
          controller.enqueue(new TextEncoder().encode('data: {"type":"tracking-changed"}\n\n'));
      };
      stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        clearTimeout(expiry);
        request.signal.removeEventListener("abort", stop);
        void listener?.unlisten().catch(() => {});
        try {
          controller.close();
        } catch {
          /* The client may have already closed the response. */
        }
      };
      request.signal.addEventListener("abort", stop, { once: true });
      try {
        listener = await runtime.db.listen("afyadawa_delivery_changes", (payload) => {
          if (payload === job) send();
        });
        if (closed) {
          await listener.unlisten();
          return;
        }
        send();
        heartbeat = setInterval(() => {
          if (!closed) controller.enqueue(new TextEncoder().encode(": heartbeat\n\n"));
        }, 15000);
        expiry = setTimeout(stop, 24000);
        if (request.signal.aborted) stop();
      } catch {
        stop();
      }
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "private, no-store",
      "x-accel-buffering": "no",
      vary: "Origin",
    },
  });
}
