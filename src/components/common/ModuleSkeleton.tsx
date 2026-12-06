/** Stable, accessible placeholder while a workspace module loads. */
export function ModuleSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading workspace module"
      className="space-y-4 motion-safe:animate-pulse"
    >
      <span className="sr-only">Loading workspace module…</span>
      <div aria-hidden="true" className="h-7 w-52 rounded bg-slate-200" />
      <div aria-hidden="true" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl border border-slate-200 bg-white" />
        ))}
      </div>
      <div aria-hidden="true" className="h-64 rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}
