import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import { WholesaleService } from '@/lib/pharmacy-service';
import type { Workspace } from '@/lib/pharmacy-types';
import { Modal, errorText, inputCls, primaryBtn, ghostBtn } from './ws-ui';

export function NewSupplierOrder({ ws, onClose, onDone }: { ws: Workspace; onClose: () => void; onDone: () => void }) {
  const { user } = useAuth();
  const scope = useInventoryScope(ws);
  const customers = useQuery({ queryKey: ['supplier-order-customers', user?.id, ws.id, ws.access?.revision], queryFn: () => WholesaleService.customers(ws.id), retry: false });
  const [branch, setBranch] = useState('');
  const [product, setProduct] = useState('');
  const [lines, setLines] = useState<{ product_id: string; quantity: number }[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const keys = useRef(new Map<string, string>());
  const customer = customers.data?.find(c => c.branch_id === branch);
  const total = lines.reduce((sum, line) => sum + line.quantity * (scope.products.find(p => p.id === line.product_id)?.selling_price ?? 0), 0);
  const valid = customer && lines.length > 0 && lines.every(l => Number.isInteger(l.quantity) && l.quantity > 0 && l.quantity <= (scope.products.find(p => p.id === l.product_id)?.stock ?? 0));
  const submit = async () => {
    if (!valid || !customer || inFlight.current) return;
    inFlight.current = true; setBusy(true);
    try {
      const payload = { supplierId: ws.id, buyerId: customer.business_id, branchId: branch, items: lines, note };
      const fingerprint = JSON.stringify(payload);
      if (!keys.current.has(fingerprint)) keys.current.set(fingerprint, crypto.randomUUID());
      await WholesaleService.createCustomerOrder({ ...payload, request: keys.current.get(fingerprint)! });
      toast.success('Order sent to the customer for approval and payment review. No stock has moved.');
      onDone(); onClose();
    } catch (error) { toast.error(errorText(error)); }
    finally { inFlight.current = false; setBusy(false); }
  };
  return <Modal contained title="Create customer order" onClose={() => { if (!busy) onClose(); }}>
    <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4">
      <p className="text-xs text-slate-500">The customer reviews and approves this order first. After payment proof and supplier confirmation, continue through preparing, dispatch, delivery and customer receiving.</p>
      {customers.isError && <p role="alert" className="text-red-700 text-xs">{errorText(customers.error)}</p>}
      {scope.error && <p role="alert" className="text-red-700 text-xs">{errorText(scope.error)}</p>}
      <label className="block text-xs font-bold">Customer and receiving branch<select aria-label="Customer and receiving branch" className={`${inputCls} mt-1`} value={branch} disabled={busy || customers.isPending} onChange={e => setBranch(e.target.value)}><option value="">Select customer branch…</option>{customers.data?.map(c => <option key={c.branch_id} value={c.branch_id}>{c.business_name} · {c.branch_name}</option>)}</select></label>
      <div className="flex gap-2"><select aria-label="Supplier product" className={inputCls} disabled={busy || scope.isLoading} value={product} onChange={e => setProduct(e.target.value)}><option value="">Choose product…</option>{scope.products.filter(p => p.is_active && p.stock > 0 && p.selling_price > 0 && !lines.some(l => l.product_id === p.id)).map(p => <option key={p.id} value={p.id}>{p.name} {p.strength} · TZS {p.selling_price.toLocaleString('en-GB')} · {p.stock} available</option>)}</select><button className={ghostBtn} disabled={!product || busy} onClick={() => { setLines(l => [...l, { product_id: product, quantity: 1 }]); setProduct(''); }}>Add</button></div>
      {lines.map(line => { const p = scope.products.find(p => p.id === line.product_id); return <div className="flex items-center gap-3 rounded-lg border p-3 text-xs" key={line.product_id}><div className="flex-1"><b>{p?.name}</b><p className="text-slate-500">{p?.strength} · TZS {p?.selling_price.toLocaleString('en-GB')} per selling unit</p></div><input aria-label={`Quantity for ${p?.name}`} type="number" min="1" step="1" max={p?.stock} className={`${inputCls} !w-20`} value={line.quantity || ''} disabled={busy} onChange={e => setLines(ls => ls.map(l => l.product_id === line.product_id ? { ...l, quantity: Number(e.target.value) } : l))} /><button className={ghostBtn} disabled={busy} onClick={() => setLines(ls => ls.filter(l => l.product_id !== line.product_id))}>Remove</button></div>; })}
      <label className="block text-xs font-bold">Order note<textarea aria-label="Customer order note" className={`${inputCls} mt-1`} maxLength={2000} value={note} disabled={busy} onChange={e => setNote(e.target.value)} /></label>
    </div>
    <div className="shrink-0 border-t p-4 flex items-center justify-between gap-3"><strong className="text-sm">TZS {total.toLocaleString('en-GB')}</strong><button className={primaryBtn} disabled={!valid || busy} onClick={() => void submit()}>{busy ? 'Sending…' : 'Send to customer for approval'}</button></div>
  </Modal>;
}
