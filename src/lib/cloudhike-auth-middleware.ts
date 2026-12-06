import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createNativeServerClient, nativeRequestIdentity } from "./cloudhike-server-client.server";
export const requireCloudHikeAuth = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const request = getRequest();
    if (request.method !== "GET" && request.headers.get("origin") !== new URL(request.url).origin)
      throw new Error("Same-origin request required");
    const { actor } = await nativeRequestIdentity(request);
    return next({
      context: {
        cloudhike: createNativeServerClient(),
        userId: actor.id,
        claims: { sub: actor.id, role: "authenticated", email: actor.email },
      },
    });
  },
);
