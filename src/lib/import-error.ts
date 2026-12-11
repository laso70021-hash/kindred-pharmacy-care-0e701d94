/** Keep a safe support reference attached to native import failures. */
export function importErrorMessage(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : fallback;
  const reference = error && typeof error === 'object' && 'reference' in error ? error.reference : null;
  return typeof reference === 'string' && /^[a-f0-9-]{36}$/i.test(reference)
    ? `${message}\nReference: ${reference}`
    : message;
}
