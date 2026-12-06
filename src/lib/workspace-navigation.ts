/** Keep the requested module when allowed; otherwise open the first granted module. */
export function accessibleWorkspaceTab(
  requested: string,
  modules: readonly { id: string }[],
): string | null {
  return modules.some((module) => module.id === requested) ? requested : (modules[0]?.id ?? null);
}
