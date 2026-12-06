let started: number | null = null;
export function startLoginTiming() {
  if (import.meta.env.DEV) {
    started = performance.now();
    loginTiming("click");
  }
}
export function loginTiming(stage: string, details: Record<string, unknown> = {}) {
  if (import.meta.env.DEV && started !== null && performance.now()-started<120000)
    console.warn(
      "AFYADAWA_LOCAL_LOGIN " +
        JSON.stringify({ stage, elapsedMs: Math.round(performance.now() - started), ...details }),
    );
}
