export function InventoryBranchSelect({
  branches,
  value,
  onChange,
  allowAll,
  className,
}: {
  branches: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
  allowAll: boolean;
  className?: string;
}) {
  return (
    <select
      aria-label="Branch"
      className={className}
      value={value}
      disabled={branches.length <= 1 && !allowAll}
      onChange={(e) => onChange(e.target.value)}
    >
      {allowAll && <option value="">All permitted branches</option>}
      {!branches.length && <option value="">No assigned branch</option>}
      {branches.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </select>
  );
}
