import { useQuery } from '@tanstack/react-query';
import { WholesaleService } from '@/lib/pharmacy-service';
import type { Workspace } from '@/lib/pharmacy-types';
import { ORDER_STATUS_LABEL } from '@/lib/supplier-portal';
import { errorText } from './ws-ui';

/** Operational inbox is independent of sales dates and the selected warehouse. */
export function SupplierOrderInbox({ ws, onOpen }: { ws: Workspace; onOpen: () => void }) {
  const orders = useQuery({
    queryKey: ['wholesale', 'dashboard-incoming', ws.id, ws.role, ws.access?.revision],
    queryFn: () => WholesaleService.orders(ws.id, 'supplier', null),
    refetchInterval: 15000,
  });
  const open = (orders.data ?? []).filter(o => !['completed', 'cancelled', 'rejected'].includes(o.status));
  return <section className="bd-card p-4 space-y-3" aria-label="Active sales orders">
    <div className="flex flex-wrap justify-between items-center gap-2">
      <h2 className="font-bold">Active sales orders{orders.isSuccess ? ` (${open.length})` : ''}</h2>
      <button className="bd-button" onClick={onOpen}>Open Sales Orders</button>
    </div>
    <p className="text-xs text-slate-500">Unfinished sales orders, including picking and deliveries, across dates and warehouses. Refreshes every 15 seconds.</p>
    {orders.isPending && <p role="status">Loading incoming orders…</p>}
    {orders.isError && <p role="alert">{errorText(orders.error)} <button className="bd-button" onClick={() => void orders.refetch()}>Retry incoming orders</button></p>}
    {orders.isSuccess && !open.length && <p>No active pharmacy orders.</p>}
    <ul className="max-h-64 overflow-auto text-sm divide-y">
      {open.slice(0,10).map(o => <li key={o.id} className="py-2 flex flex-wrap justify-between gap-2">
        <button className="bd-link" onClick={onOpen}>{o.order_number} · {o.buyer_name}</button>
        <span>{ORDER_STATUS_LABEL[o.status] ?? o.status}</span>
      </li>)}
    </ul>
  </section>;
}
