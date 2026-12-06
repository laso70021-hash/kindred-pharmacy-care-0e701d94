import type { NitroConfig } from "nitro/types";
import { VitePWA } from "vite-plugin-pwa";
import { workspaceWorkbox } from "./scripts/pwa-workbox.mjs";
// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  vite: {
    server: { watch: { ignored: ["**/tmp/**", "**/.local-stock/**"] } },
    plugins: [
      VitePWA({
        registerType: "prompt",
        injectRegister: false,
        outDir: ".output/public",
        manifest: {
          name: "AfyaDawa Pharmacy",
          short_name: "AfyaDawa",
          description: "Pharmacy inventory, sales and offline transactions",
          start_url: "/pharmacy",
          scope: "/",
          display: "standalone",
          theme_color: "#0f172a",
          background_color: "#ffffff",
          icons: [
            {
              src: "/brand/app-icon.svg",
              sizes: "any",
              type: "image/svg+xml",
              purpose: "any maskable",
            },
          ],
        },
        // Test offline builds with build:local; caching Vite source modules breaks HMR.
        devOptions: { enabled: false },
        workbox: workspaceWorkbox(),
      }),
    ],
  },
  nitro: {
    ...(process.env["NETLIFY"] ? { preset: "netlify" } : {}),
    ...(process.env["VERCEL"] ? { preset: "vercel" } : {}),
    ...(process.env["LOCAL_PREVIEW"] === "1" ? { preset: "node-server" } : {}),
    ...({
      routeRules: {
        "/assets/**": { headers: { "cache-control": "public, max-age=31536000, immutable" } },
        "/brand/**": {
          headers: { "cache-control": "public, max-age=86400, stale-while-revalidate=604800" },
        },
        "/api/**": { headers: { "cache-control": "no-store" } },
        "/sw.js": { headers: { "cache-control": "no-cache, max-age=0, must-revalidate" } },
      },
    } satisfies Pick<NitroConfig, "routeRules">),
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
