/** Shared by native builds and the final Vercel static-output generator. */
export function workspaceWorkbox() {
  return {
    navigateFallback: null,
    cleanupOutdatedCaches: true,
    globPatterns: ["**/*.{js,css,woff2,png,jpg,svg,ico,webmanifest,mp3,webp,avif}", "offline.html"],
    globIgnores: [
      "**/brand/hero-pharmacist.png",
      "**/brand/storefront.png",
      "**/brand/laptop_dashboard.png",
      "**/brand/hero_storefront.png",
    ],
    maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
    runtimeCaching: [
      {
        urlPattern: ({ request, url }) =>
          request.mode === "navigate" &&
          url.origin === self.location.origin &&
          ["/", "/pharmacy", "/admin", "/account"].includes(url.pathname),
        handler: "NetworkFirst",
        options: {
          cacheName: "afyadawa-shell-v2",
          // A slow server must not reopen an old saved workspace; offline still falls back at once.
          networkTimeoutSeconds: 12,
          precacheFallback: { fallbackURL: "/offline.html" },
          matchOptions: { ignoreSearch: true },
          cacheableResponse: { statuses: [200] },
          expiration: { maxEntries: 8, maxAgeSeconds: 30 * 86400 },
        },
      },
      {
        urlPattern: ({ request, url }) =>
          url.origin === self.location.origin &&
          ["script", "style", "font", "image"].includes(request.destination) &&
          !url.pathname.startsWith("/api/"),
        handler: "NetworkFirst",
        options: {
          cacheName: "afyadawa-assets-v1",
          networkTimeoutSeconds: 3,
          cacheableResponse: { statuses: [200] },
          expiration: { maxEntries: 300, maxAgeSeconds: 30 * 86400 },
        },
      },
    ],
  };
}
