/** Only bounded, authenticated import RPCs get a longer transaction-local budget. */
export function bulkImportStatementTimeout(input: {
  kind: string; name?: string; args?: Record<string, unknown>;
}): number | null {
  const rows = input.args?.['_rows'];
  if (input.kind !== 'rpc' || !Array.isArray(rows) || rows.length < 1 || rows.length > 5000)
    return null;
  if (input.name === 'enterprise_import_preview') return 120_000;
  if (input.name === 'enterprise_commit_import' || input.name === 'import_business_rows')
    return 300_000;
  return null;
}
