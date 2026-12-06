import { context, propagation, ROOT_CONTEXT, trace, SpanStatusCode } from "@opentelemetry/api";
import { performanceRoute } from "./performance";
const tracer = trace.getTracer("afyadawa");
export async function performanceSpan<T>(name: string, run: () => Promise<T>): Promise<T> {
  return tracer.startActiveSpan(name, async (span) => {
    const started = performance.now();
    let failed = false;
    try {
      return await run();
    } catch (error) {
      failed = true;
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      if (process.env["PERFORMANCE_LOG_ENABLED"] === "1")
        console.info(
          JSON.stringify({
            type: "operation-performance",
            operation: name,
            durationMs: Math.round(performance.now() - started),
            error: failed,
          }),
        );
      span.end();
    }
  });
}
export async function observeRequest(request: Request, run: () => Promise<Response>) {
  // Accept trace context only; baggage and raw URLs/headers are never recorded.
  const parent = propagation.extract(ROOT_CONTEXT, {
    traceparent: request.headers.get("traceparent") ?? "",
  });
  return context.with(parent, () =>
    tracer.startActiveSpan("http.server", async (span) => {
      const start = performance.now(),
        cpu = process.cpuUsage();
      try {
        const response = await run();
        const duration = Math.round((performance.now() - start) * 10) / 10;
        span.setAttribute("http.route", performanceRoute(new URL(request.url).pathname));
        span.setAttribute("http.response.status_code", response.status);
        if (response.status >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
        const headers = new Headers(response.headers);
        headers.append("Server-Timing", `app;dur=${duration}`);
        const usage = process.cpuUsage(cpu);
        if (process.env["PERFORMANCE_LOG_ENABLED"] === "1")
          console.info(
            JSON.stringify({
              type: "http-performance",
              route: performanceRoute(new URL(request.url).pathname),
              status: response.status,
              durationMs: duration,
              rssBytes: process.memoryUsage().rss,
              cpuMicros: usage.user + usage.system,
            }),
          );
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      } finally {
        span.end();
      }
    }),
  );
}
