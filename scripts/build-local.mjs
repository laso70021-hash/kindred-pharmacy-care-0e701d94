import { spawnSync } from "node:child_process";
// A portable production preview for Windows. Hosted builds retain their existing preset.
const result = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build"], {
  stdio: "inherit",
  env: { ...process.env, LOCAL_PREVIEW: "1" },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
