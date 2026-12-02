export function InventoryBranchSelect({ branches, value, onChange, allowAll, className }: {
  branches: { id: string; name: string }[]; value: string; onChange: (id: string) => void; allowAll: boolean; className?: string;
}) {
  if (branches.length <= 1) return null;
  return <select aria-label="Branch" className={className} value={value} disabled={branches.length <= 1} onChange={e => onChange(e.target.value)}>
    {allowAll && <option value="">Organization-wide inventory</option>}
    {!branches.length && <option value="">No assigned branch</option>}
    {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
  </select>;
}
