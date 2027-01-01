import type { Workspace, WsBatch, WsProduct } from './pharmacy-types';

/** null is explicitly business-wide; an empty array grants no branches. */
export function workspaceBranchIds(ws: Workspace): string[] | null {
  if (ws.role === 'owner' || ws.role === 'admin') return null;
  return ws.assigned_branch_ids === null ? null : [...new Set(ws.assigned_branch_ids ?? [])].sort();
}

export function resolveInventoryBranch(ids: string[] | null, available: { id: string; is_main?: boolean }[], selected: string | null): string {
  const allowed = available.filter(b => ids === null || ids.includes(b.id));
  if (selected && allowed.some(b => b.id === selected)) return selected;
  // HQ/Main is a branch; aggregation requires an explicit selection.
  if (selected === '' && ids === null) return '';
  return allowed.find(b => b.is_main)?.id ?? allowed[0]?.id ?? '';
}

export function inventoryProducts(products: WsProduct[], batches: WsBatch[], branch = ''): WsProduct[] {
  const grouped = new Map<string, WsBatch[]>();
  for (const b of batches) {
    if (branch && b.branch_id !== branch) continue;
    const list = grouped.get(b.product_id) ?? [];
    list.push(b); grouped.set(b.product_id, list);
  }
  // A branch-owned product stays available in its branch even before its first
  // receipt, so staff can edit, receive, or remove it there.
  return products.filter(p => grouped.has(p.id) || (!!branch && p.branch_id === branch)).map(p => {
    const live = (grouped.get(p.id) ?? []).filter(b => b.quantity > 0 && b.days_to_expiry >= 0);
    const physical = live.reduce((n,b) => n + b.quantity, 0);
    const reserved = branch ? p.reserved_by_branch?.[branch] ?? 0 : Object.values(p.reserved_by_branch ?? {}).reduce((a,b) => a+b,0);
    const stock = Math.max(0, physical - reserved);
    const byBranch: Record<string,number> = {};
    for (const b of live) { const id=b.branch_id ?? 'none'; byBranch[id]=(byBranch[id] ?? 0)+b.quantity; }
    for (const id of Object.keys(byBranch)) byBranch[id]=Math.max(0,(byBranch[id] ?? 0)-(p.reserved_by_branch?.[id] ?? 0));
    const cost = physical > 0 ? live.reduce((n,b) => n + b.quantity*b.cost_per_unit,0)/physical : p.cost_price;
    return { ...p, stock, stock_by_branch: byBranch, cost_price: cost, nearest_expiry: live.map(b => b.expiry_date).sort()[0] ?? null };
  });
}
