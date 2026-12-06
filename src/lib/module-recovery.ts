export function isModuleLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|ChunkLoadError|error loading dynamically imported module/i.test(
    message,
  );
}
/** React.lazy caches rejected imports; resetting the route cannot refetch them. */
export function retryModule(error: unknown, reset: () => void, reload: () => void) {
  if (isModuleLoadError(error)) reload();
  else reset();
}
