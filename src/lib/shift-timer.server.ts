import type postgres from "postgres";

// One loop per Hostinger Node process. The database lock serializes overlapping
// instances during deployment. The database owns both eligibility and timestamps.
const runtime = globalThis as typeof globalThis & { shiftTimer?: ReturnType<typeof setInterval> };
export function startShiftTimer(db: postgres.Sql, sourceProject: string) {
  if (runtime.shiftTimer) return;
  let running = false;
  const sweep = async () => {
    if (running) return;
    running = true;
    try {
      await db`SELECT afyadawa_private.end_due_shifts()
        FROM afyadawa_primary.workspace_state w JOIN afyadawa_primary.migration_state g USING(singleton)
        WHERE w.singleton AND w.operational_ready AND w.runtime_environment='production'
          AND g.mode='active' AND g.source_project=${sourceProject}`;
    } catch (error) {
      console.error("Shift timer will retry", (error as { code?: string }).code);
    } finally {
      running = false;
    }
  };
  runtime.shiftTimer = setInterval(sweep, 20_000);
  runtime.shiftTimer.unref?.();
  void sweep();
}
