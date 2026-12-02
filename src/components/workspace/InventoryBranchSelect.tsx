export function InventoryBranchSelect({ branches, value, onChange, allowAll, className, disabled=false }: {
  branches: { id: string; name: string }[]; value: string; onChange: (id: string) => void; allowAll: boolean; className?: string; disabled?: boolean;
}) {
  if (branches.length <= 1) return null;
  return <select aria-label="Branch" className={className} value={value} disabled={disabled || branches.length <= 1} onChange={e => onChange(e.target.value)}>
    {allowAll && <option value="">Organization-wide inventory</option>}
    {!branches.length && <option value="">No assigned branch</option>}
    {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
  </select>;
}
