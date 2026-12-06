import { createFileRoute } from "@tanstack/react-router";
import { validPerformanceSample } from "@/lib/performance";
let windowStart = 0,
  count = 0;
export async function receivePerformance(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response(null, { status: 403, headers });
  if (Date.now() - windowStart > 60000) {
    windowStart = Date.now();
    count = 0;
  }
  if (++count > 600) return new Response(null, { status: 429, headers });
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400, headers });
  try {
    let bytes = 0;
    const parts: Uint8Array[] = [];
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.length;
      if (bytes > 2048) {
        await reader.cancel();
        return new Response(null, { status: 413, headers });
      }
      parts.push(part.value);
    }
    const body = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (!validPerformanceSample(body)) return new Response(null, { status: 400, headers });
    console.info(JSON.stringify({ type: "web-vital", ...body }));
    return new Response(null, { status: 204, headers });
  } catch {
    return new Response(null, { status: 400, headers });
  }
}
export const Route = createFileRoute("/api/performance")({
  server: { handlers: { POST: ({ request }) => receivePerformance(request) } },
});
