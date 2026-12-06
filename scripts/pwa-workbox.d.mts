import type { GenerateSWOptions } from "workbox-build";
export function workspaceWorkbox(): Omit<GenerateSWOptions, "globDirectory" | "swDest">;
