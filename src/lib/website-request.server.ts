import { BUSINESS_DOMAIN } from "./business-domain";

/** Keep navigation on one cookie origin. Never forward a submitted form or API body. */
export function canonicalWebsiteRequest(request: Request): Request | Response {
  const url = new URL(request.url);
  const configured = process.env["CLOUDHIKE_AUTH_ORIGIN"]?.trim().replace(/\/$/, "");
  const page =
    (request.method === "GET" || request.method === "HEAD") && !url.pathname.startsWith("/api/");
  const local = "http://127.0.0.1:5173";
  const production = "https://www." + BUSINESS_DOMAIN;
  const hostinger = process.env["AFYADAWA_HOSTINGER_HTTPS"] === "1" && configured === production;

  if (
    page &&
    ((process.env["CLOUDHIKE_AUTH_DEVELOPMENT"] === "1" &&
      configured === local &&
      url.origin === "http://localhost:5173") ||
      (hostinger &&
        !url.port &&
        (url.hostname === BUSINESS_DOMAIN ||
          url.hostname === process.env["AFYADAWA_PREVIEW_HOST"])))
  ) {
    // Append the path to a fixed origin so even a leading double slash stays local.
    return new Response(null, {
      status: 302,
      headers: { Location: configured + url.pathname + url.search, "Cache-Control": "no-store" },
    });
  }

  // The Hostinger TLS proxy connects to Nitro over HTTP. Only restore the scheme
  // for the exact configured site. Never derive the host from forwarding headers.
  if (
    hostinger &&
    url.origin === "http://www." + BUSINESS_DOMAIN &&
    request.headers.get("x-forwarded-proto") === "https"
  ) {
    url.protocol = "https:";
    return new Request(url, request);
  }
  return request;
}
