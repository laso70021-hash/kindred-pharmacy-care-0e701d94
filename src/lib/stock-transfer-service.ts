import { supabase as typed } from '@/integrations/supabase/client';
import type { TransferStatus } from './stock-transfers';
import type { StockRequestRow } from './stock-request';
import { localStockEnabled, localStockRpc } from './local-stock-client';
// Tables are newer than the generated types; keep the cast local to this file.
const db = typed as unknown as { from: (t: string) => any; rpc: (f: string, a: object) => any };
const rpc = (name: string, args: object) => localStockEnabled ? localStockRpc(name, args) : db.rpc(name, args);
const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

export interface TransferBatch { batch_number: string; expiry_date: string; quantity: number }
export interface TransferItem { id: string; product_id: string; product_name: string; sku: string; requested_qty: number; approved_qty: number | null; dispatched_qty: number | null; received_qty: number | null; damaged_qty: number | null; note: string | null; batches: TransferBatch[] }
export interface TransferEvent { action: string; actor_id: string | null; note: string | null; created_at: string }
export interface StockTransfer {
  receipt_discrepancy?: { reported_by: string; reported_at: string; comments: { item_id: string; note: string }[]; note: string | null; resolved_at: string | null; resolution_note: string | null } | null;
  required_delivery_date?: string | null;
  id: string; transfer_number: string; status: TransferStatus; priority: string; reason: string | null; notes: string | null;
  decision_note: string | null; receive_note: string | null;
  from_branch_id: string | null; to_branch_id: string;
  requested_by: string | null; approved_by: string | null; dispatched_by: string | null; received_by: string | null;
  created_at: string; approved_at: string | null; dispatched_at: string | null; received_at: string | null;
  items: TransferItem[]; events: TransferEvent[];
}

export const StockTransferService = {
  async requestCatalogue(pid: string, to: string, from: string | null): Promise<StockRequestRow[]> {
    return ok(await rpc('stock_request_catalogue', { _pharmacy: pid, _to_branch: to, _from_branch: from })) as StockRequestRow[];
  },
  async list(pid: string, branch: string | null = null): Promise<StockTransfer[]> {
    let query = db.from('stock_transfers')
      .select('*, stock_transfer_items(*, products(name, sku), stock_transfer_batches(batch_number, expiry_date, quantity)), stock_transfer_events(action, actor_id, note, created_at)')
      .eq('pharmacy_id', pid);
    if (branch) {
      if (!/^[0-9a-f-]{36}$/i.test(branch)) throw new Error('Invalid branch');
      query=query.or(`from_branch_id.eq.${branch},to_branch_id.eq.${branch}`);
    }
    const rows = ok(await (localStockEnabled ? localStockRpc('list', { _pharmacy: pid, _branch: branch }) : query.order('created_at', { ascending: false }).limit(500))) as any[];
    return rows.map((t) => ({
      ...t,
      items: (t.stock_transfer_items ?? []).map((i: any) => ({ ...i, product_name: i.products?.name ?? 'Product', sku: i.products?.sku ?? '', batches: i.stock_transfer_batches ?? [] })),
      events: [...(t.stock_transfer_events ?? [])].sort((a: TransferEvent, b: TransferEvent) => a.created_at.localeCompare(b.created_at)),
    }));
  },
  async request(a: { pid: string; to: string; from: string | null; items: { product_id: string; quantity: number }[]; priority: string; reason: string; notes: string; requiredBy:string; key:string }) {
    return ok(await rpc('submit_stock_request', { _pharmacy: a.pid, _to_branch: a.to, _from_branch: a.from, _items: a.items, _priority: a.priority, _reason: a.reason, _notes: a.notes,_required_by:a.requiredBy,_key:a.key })) as string;
  },
  async review(id: string, decision: 'approve' | 'reject', from: string | null, items: { item_id: string; quantity: number }[], note: string) {
    ok(await rpc('review_stock_transfer', { _transfer: id, _decision: decision, _from_branch: from, _items: items, _note: note }));
  },
  async dispatch(id: string, note: string) { ok(await rpc('dispatch_stock_transfer', { _transfer: id, _note: note })); },
  async receive(id: string, items: { item_id: string; note: string }[], note: string) {
    return ok(await rpc('receive_stock_transfer', { _transfer: id, _items: items, _note: note })) as string;
  },
  async reportDiscrepancy(id: string, items: { item_id: string; note: string }[], note: string) {
    return ok(await rpc('report_stock_receipt_discrepancy', { _transfer: id, _items: items, _note: note })) as string;
  },
  async resolveDiscrepancy(id: string, items: { item_id: string; received: number; damaged: number; note: string }[], note: string) {
    return ok(await rpc('resolve_stock_receipt_discrepancy', { _transfer: id, _items: items, _note: note })) as string;
  },
  async cancel(id: string, note: string) { ok(await rpc('cancel_stock_transfer', { _transfer: id, _note: note })); },
};
