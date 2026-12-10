import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
export const businessHostMiddleware = createMiddleware().server(async ({ next }) => {
  const request = getRequest(),
    url = new URL(request.url);
  if (
    request.method === "GET" &&
    url.pathname === "/" &&
    request.headers.get("accept")?.includes("text/html")
  ) {
    const { businessHostSlug, BUSINESS_DOMAIN } = await import("./business-domain");
    let slug: string | null = null;
    try {
      slug = businessHostSlug(
        url.hostname,
        process.env["CLOUDHIKE_BUSINESS_DOMAIN"] || BUSINESS_DOMAIN,
      );
    } catch {
      return new Response("Business address not found", { status: 404 });
    }
    if (slug) {
      const { primaryRuntime } = await import("./primary-runtime.server");
      try {
        await primaryRuntime(request).ensureBusinessHost();
      } catch {
        return new Response("Business address not found", {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        });
      }
      return new Response(null, {
        status: 302,
        headers: { Location: "/pharmacy", "Cache-Control": "no-store" },
      });
    }
  }
  return next();
});
