/** Only retain same-app shift-report paths across sign-in. Never accept arbitrary redirect URLs. */
export function isShiftReportPath(path: string): boolean {
  return /^\/pharmacy\?id=[a-f0-9-]{36}#shifts\/[a-f0-9-]{36}$/i.test(path);
}
