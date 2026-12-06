import { readdir, readFile, access } from "node:fs/promises";
import { resolve, join, relative, isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { workspaceWorkbox } from "./pwa-workbox.mjs";
/** Generate after Nitro has finalized the actual Vercel static assets. */
export async function publishPwa(destination) {
  if (!(await readdir(destination)).includes("assets"))
    throw new Error("Vercel static output is not prepared");
  const { generateSW } = await import("workbox-build");
  const result = await generateSW({
    ...workspaceWorkbox(),
    globDirectory: destination,
    swDest: join(destination, "sw.js"),
    sourcemap: false,
  });
  const worker = await readFile(join(destination, "sw.js"), "utf8");
  // Refuse to publish a worker that references absent precached assets.
  const urls = [...worker.matchAll(/\burl:"([^"]+)"/g)].map((match) => match[1]);
  if (!urls.length) throw new Error("PWA precache is empty");
  if (
    urls.some((url) =>
      ["/", "/pharmacy", "/admin", "/account"].includes(
        new URL(url, "https://app.invalid").pathname,
      ),
    )
  )
    throw new Error("SSR workspace documents must use NetworkFirst");
  for (const url of urls) {
    const pathname = decodeURIComponent(url.split("?")[0]).replace(/^\//, "");
    const file = resolve(destination, pathname);
    const inside = relative(resolve(destination), file);
    if (inside.startsWith("..") || isAbsolute(inside)) throw new Error("Invalid precache path");
    await access(file);
  }
  return { files: result.filePaths.length, precacheAssets: urls.length };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.env.VERCEL) console.log(JSON.stringify(await publishPwa(".vercel/output/static")));
  else console.log("PWA output already resides in the native static directory.");
}
