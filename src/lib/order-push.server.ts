import type { nativeRequestIdentity } from "./cloudhike-server-client.server";
import { executeCloudQuery } from "./cloudhike-query.server";
import { primarySessionToken } from "./primary-auth-handler.server";
type Context = Awaited<ReturnType<typeof nativeRequestIdentity>>;
export async function orderPushResponse(request: Request, ctx: Context) {
  const url = new URL(request.url),
    supplier = url.searchParams.get("supplier") ?? "",
    warehouse = url.searchParams.get("warehouse") ?? "";
  if (!/^[a-f0-9-]{36}$/i.test(supplier) || !/^[a-f0-9-]{36}$/i.test(warehouse))
    return new Response("Invalid workspace", { status: 400 });
  if (request.headers.get("origin") && request.headers.get("origin") !== url.origin)
    return new Response("Origin denied", { status: 403 });
  const authorize = async () => {
    const actor = await ctx.runtime.sessions.authenticate(primarySessionToken(request));
    if (actor.id !== ctx.actor.id) throw new Error("Session changed");
    const result = await executeCloudQuery(ctx.runtime.db, actor, {
      kind: "rpc",
      name: "supplier_pos_order_inbox",
      args: { _supplier: supplier, _warehouse: warehouse },
      requestId: crypto.randomUUID(),
    });
    if (result.error) throw new Error("Order access denied");
  };
  try {
    await authorize();
  } catch {
    return new Response("Order access denied", { status: 403 });
  }
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false,
        busy = false,
        again = false;
      let listener: { unlisten: () => Promise<void> } | undefined;
      let heartbeat: ReturnType<typeof setInterval> | undefined,
        expiry: ReturnType<typeof setTimeout> | undefined;
      const send = (event: string) => {
        if (!closed)
          controller.enqueue(
            new TextEncoder().encode(`data: ${JSON.stringify({ type: event })}\n\n`),
          );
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
        } catch {}
      };
      const changed = async () => {
        if (closed) return;
        if (busy) {
          again = true;
          return;
        }
        busy = true;
        try {
          await authorize();
          send("orders-changed");
        } catch {
          stop();
        } finally {
          busy = false;
          if (again) {
            again = false;
            void changed();
          }
        }
      };
      request.signal.addEventListener("abort", stop, { once: true });
      try {
        listener = await ctx.runtime.db.listen("afyadawa_order_changes", (payload) => {
          if (payload === supplier) void changed();
        });
        if (closed) {
          await listener.unlisten();
          return;
        }
        await authorize();
        send("ready");
        heartbeat = setInterval(() => {
          void authorize()
            .then(() => {
              if (!closed) controller.enqueue(new TextEncoder().encode(": heartbeat\n\n"));
            })
            .catch(stop);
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
      vary: "Cookie, Origin",
    },
  });
}
