import { hasPermission } from '@/lib/access';
import { useMemo, useState, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Package, Clock, Truck, CheckCircle2, AlertTriangle, Plus, RefreshCw, Search, Check, X, Send, PackageCheck, Download } from 'lucide-react';
import type { Workspace } from '@/lib/pharmacy-types';
import { WorkspaceService } from '@/lib/pharmacy-service';
import { isReadOnly } from '@/lib/workspace';
import { StockTransferService, type StockTransfer } from '@/lib/stock-transfer-service';
import { TRANSFER_STATUS, transferCounts, canApproveTransfer, canDispatchTransfer, canReceiveTransfer, canRequestTransfer, type TransferRole, type TransferStatus } from '@/lib/stock-transfers';
import { localStockEnabled } from '@/lib/local-stock-client';
import { formatDateDeterministic } from '@/lib/utils';
import { Modal, Field, Empty, SectionHeader, inputCls, primaryBtn, ghostBtn, cardCls, errorText } from './ws-ui';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import { filterStockRequests, stockRequestNeed, receiptComments, type StockRequestFilter } from '@/lib/stock-request';

export function TransfersTab({ ws, userId }: { ws: Workspace; userId: string }) {
  const pid = ws.id;
  const role = ws.role as TransferRole;
  const ro = isReadOnly(ws.status, ws.role);
  const qc = useQueryClient();
  const { products, branches, key, branch, ready } = useInventoryScope(ws);
  const { data: list = [], isLoading, refetch, isFetching } = useQuery({ queryKey: key('transfers',branch), queryFn: () => StockTransferService.list(pid,branch||null), enabled:ready });
  const { data: staff = [] } = useQuery({ queryKey: ['ws', pid, 'staff'], queryFn: () => WorkspaceService.getStaff(pid) });
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | TransferStatus>('all');
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<{ t: StockTransfer; mode: 'review' | 'receive' | 'view' | 'resolve' } | null>(null);
  const bName = (id: string | null) => (id ? branches.find((b) => b.id === id)?.name ?? 'Branch' : 'Not chosen yet');
  const person = (id: string | null) => (!id ? '—' : id === userId ? 'You' : staff.find((s) => s.user_id === id)?.full_name || 'Owner');
  const c = transferCounts(list);
  const shown = list.filter((t) => (status === 'all' || t.status === status) &&
    `${t.transfer_number} ${bName(t.from_branch_id)} ${bName(t.to_branch_id)} ${t.reason ?? ''} ${t.items.map((i) => i.product_name).join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['ws', pid] }); };

  const dispatch = async (t: StockTransfer) => {
    if (!confirm(`Dispatch ${t.transfer_number}? Stock will leave ${bName(t.from_branch_id)} now.`)) return;
    try { await StockTransferService.dispatch(t.id, ''); toast.success('Dispatched — stock is now in transit'); refresh(); } catch (e) { toast.error(errorText(e)); }
  };
  const cancel = async (t: StockTransfer) => {
    if (!confirm(`Cancel ${t.transfer_number}?`)) return;
    try { await StockTransferService.cancel(t.id, ''); toast.success('Transfer cancelled'); refresh(); } catch (e) { toast.error(errorText(e)); }
  };
  const exportCsv = () => {
    const rows = [['Transfer', 'Status', 'From', 'To', 'Product', 'Requested', 'Approved', 'Dispatched', 'Received', 'Damaged', 'Requested by', 'Approved by', 'Received by', 'Date']];
    for (const t of shown) for (const i of t.items) rows.push([t.transfer_number, TRANSFER_STATUS[t.status].label, bName(t.from_branch_id), bName(t.to_branch_id), i.product_name,
      String(i.requested_qty), String(i.approved_qty ?? ''), String(i.dispatched_qty ?? ''), String(i.received_qty ?? ''), String(i.damaged_qty ?? ''), person(t.requested_by), person(t.approved_by), person(t.received_by), t.created_at]);
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'stock-transfers.csv'; a.click();
  };

  const cards = [
    { l: 'Total Transfers', v: c.total, I: Package, cls: 'text-blue-600' },
    { l: 'Pending Approval', v: c.pending, I: Clock, cls: 'text-amber-600' },
    { l: 'Awaiting Dispatch', v: c.awaitingDispatch, I: Send, cls: 'text-indigo-600' },
    { l: 'In Transit', v: c.inTransit, I: Truck, cls: 'text-sky-600' },
    { l: 'Completed', v: c.completed, I: CheckCircle2, cls: 'text-emerald-600' },
    { l: 'Discrepancies', v: c.discrepancies, I: AlertTriangle, cls: 'text-rose-600' },
  ];

  return (
    <div className="space-y-4">
      {localStockEnabled && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">Local stock sandbox · requests, dispatch and receipts change only this device’s database copy.</p>}
      <SectionHeader title="Stock Transfers" subtitle="Request stock from another branch, approve, dispatch and receive it — every step is recorded."
        action={<div className="flex gap-2">
          {(ws.access?hasPermission(ws,'inventory.transfer',ws.active_branch_id??null,true):canRequestTransfer(role)) && <button className={primaryBtn} disabled={ro || branches.length < 1} onClick={() => setCreating(true)}><Plus className="w-3.5 h-3.5" /> Request stock</button>}
          <button className={ghostBtn} onClick={() => void refetch()}><RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} /> Refresh</button>
        </div>} />
      {branches.length < 1 && <p className="text-xs text-slate-500">No branch is assigned to you yet.</p>}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {cards.map(({ l, v, I, cls }) => <div key={l} className={`${cardCls} p-4 flex items-start justify-between`}>
          <div><div className="text-[11px] font-semibold text-slate-500">{l}</div><div className={`text-2xl font-black mt-1 ${cls}`}>{v}</div></div><I className={`w-6 h-6 ${cls}`} /></div>)}
      </div>
      <div className={`${cardCls} p-3 flex flex-col sm:flex-row gap-2`}>
        <div className="relative flex-1"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${inputCls} pl-9`} placeholder="Search transfers, branches or products…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className={`${inputCls} sm:w-56`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">All statuses</option>{(Object.keys(TRANSFER_STATUS) as TransferStatus[]).map((s) => <option key={s} value={s}>{TRANSFER_STATUS[s].label}</option>)}
        </select>
        <button className={ghostBtn} onClick={exportCsv} disabled={!shown.length}><Download className="w-3.5 h-3.5" /> Export CSV</button>
      </div>
      <div className={`${cardCls} overflow-x-auto`}>
        <div className="px-4 pt-4 font-black">Transfers ({shown.length})</div>
        {isLoading ? <div className="p-4"><Empty>Loading transfers…</Empty></div> : shown.length === 0 ? <div className="p-4"><Empty>No transfers yet.</Empty></div> :
        <table className="w-full text-sm min-w-[900px]">
          <thead><tr className="text-left text-xs text-slate-500 border-b border-slate-100">
            <th className="p-3">Transfer #</th><th className="p-3">From</th><th className="p-3">To</th><th className="p-3">Items</th><th className="p-3">Status</th><th className="p-3">Requested by</th><th className="p-3">Date</th><th className="p-3">Actions</th></tr></thead>
          <tbody>{shown.map((t) => {
            const units = t.items.reduce((a, i) => a + (i.dispatched_qty ?? i.approved_qty ?? i.requested_qty), 0);
            return <tr key={t.id} className="border-b border-slate-50 align-top">
              <td className="p-3"><button className="font-bold text-blue-700 hover:underline" onClick={() => setOpen({ t, mode: 'view' })}>{t.transfer_number}</button>
                {t.reason && <div className="text-[11px] text-slate-500 max-w-[200px] truncate">{t.reason}</div>}
                {t.priority !== 'normal' && <div className="text-[10px] font-bold uppercase text-rose-600">{t.priority}</div>}</td>
              <td className="p-3">{bName(t.from_branch_id)}</td>
              <td className="p-3">{bName(t.to_branch_id)}</td>
              <td className="p-3">{units}<div className="text-[11px] text-slate-500">{t.items.length} product{t.items.length === 1 ? '' : 's'}</div></td>
              <td className="p-3"><span className={`text-[11px] font-bold px-2 py-1 rounded-full whitespace-nowrap ${TRANSFER_STATUS[t.status].cls}`}>{t.receipt_discrepancy && !t.receipt_discrepancy.resolved_at ? 'Discrepancy · receipt on hold' : TRANSFER_STATUS[t.status].label}</span></td>
              <td className="p-3">{person(t.requested_by)}{t.approved_by && <div className="text-[11px] text-slate-500">Reviewed: {person(t.approved_by)}</div>}</td>
              <td className="p-3 text-xs">{formatDateDeterministic(t.created_at)}{t.received_at && <div className="text-slate-500">Received {formatDateDeterministic(t.received_at)}</div>}</td>
              <td className="p-3"><div className="flex flex-wrap gap-1.5">
                {t.status === 'pending' && (ws.access?hasPermission(ws,'inventory.approve_transfer',t.from_branch_id??t.to_branch_id,true):canApproveTransfer(role)) && <button className={primaryBtn} disabled={ro} onClick={() => setOpen({ t, mode: 'review' })}><Check className="w-3.5 h-3.5" /> Review</button>}
                {t.status === 'approved' && (ws.access?hasPermission(ws,'inventory.dispatch',t.from_branch_id,true):canDispatchTransfer(role)) && <button className={primaryBtn} disabled={ro} onClick={() => void dispatch(t)}><Truck className="w-3.5 h-3.5" /> Dispatch</button>}
                {t.status === 'in_transit' && (ws.access?hasPermission(ws,'inventory.receive',t.to_branch_id,true):(canReceiveTransfer(role) || t.requested_by === userId)) && <button className={primaryBtn} disabled={ro} onClick={() => setOpen({ t, mode: 'receive' })}><PackageCheck className="w-3.5 h-3.5" /> Receive</button>}
                {(t.status === 'pending' && (t.requested_by === userId || (ws.access?hasPermission(ws,'inventory.approve_transfer',t.from_branch_id??t.to_branch_id,true):canApproveTransfer(role))) || t.status === 'approved' && (ws.access?hasPermission(ws,'inventory.approve_transfer',t.from_branch_id??t.to_branch_id,true):canApproveTransfer(role))) &&
                  <button className={ghostBtn} disabled={ro} onClick={() => void cancel(t)}><X className="w-3.5 h-3.5" /> Cancel</button>}
                <button className={ghostBtn} onClick={() => setOpen({ t, mode: 'view' })}>Details</button>
                {t.receipt_discrepancy && !t.receipt_discrepancy.resolved_at && t.receipt_discrepancy.reported_by !== userId && hasPermission(ws,'inventory.approve_transfer',t.to_branch_id,true) && hasPermission(ws,'inventory.receive',t.to_branch_id,true) && <button className={primaryBtn} disabled={ro} onClick={() => setOpen({ t, mode: 'resolve' })}>Resolve discrepancy</button>}
              </div></td>
            </tr>;
          })}</tbody>
        </table>}
      </div>
      {creating && <RequestModal pid={pid} userId={userId} revision={ws.access?.revision??''} branches={branches} onClose={() => setCreating(false)} onDone={() => { setCreating(false); refresh(); }} />}
      {open && <TransferModal t={open.t} mode={open.mode} bName={bName} person={person} branches={branches} products={products} onClose={() => setOpen(null)} onDone={() => { setOpen(null); refresh(); }} />}
    </div>
  );
}

type Br = { id: string; name: string; code: string };
type Pr = { id: string; name: string; sku: string; barcode: string; generic_name: string; strength: string; dosage_form: string; is_active: boolean; min_stock_level: number; stock_by_branch: Record<string, number> };

function RequestModal({ pid, userId, revision, branches, onClose, onDone }: { pid: string; userId:string; revision:string; branches: Br[]; onClose: () => void; onDone: () => void }) {
  const [to, setTo] = useState(branches[0]?.id ?? '');
  const [from, setFrom] = useState('');
  const [q, setQ] = useState('');
  const [qty, setQty] = useState<Record<string, number>>({});
  const [priority, setPriority] = useState('normal');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [requiredBy,setRequiredBy]=useState('');
  const [requestKey,setRequestKey]=useState(()=>crypto.randomUUID());
  const submitting=useRef(false);
  useEffect(()=>{setRequestKey(crypto.randomUUID());},[to,from,qty,priority,reason,notes,requiredBy]);
  const [filter, setFilter] = useState<StockRequestFilter>('all');
  const catalogue = useQuery({ queryKey: ['ws', pid, 'stock-request-catalogue', userId,revision,to, from], queryFn: () => StockTransferService.requestCatalogue(pid, to, from || null), enabled: !!to, retry: false });
  const found = useMemo(() => filterStockRequests(catalogue.data ?? [], filter, q), [catalogue.data, filter, q]);
  const picked = Object.entries(qty).filter(([, n]) => n > 0);
  const submit = async () => {
    if(submitting.current) return;
    submitting.current=true;
    setBusy(true);
    try { await StockTransferService.request({ pid, to, from: from || null, items: picked.map(([product_id, quantity]) => ({ product_id, quantity })), priority, reason, notes,requiredBy,key:requestKey }); toast.success('Stock request sent for approval'); onDone(); }
    catch (e) { toast.error(errorText(e)); } finally { setBusy(false);submitting.current=false; }
  };
  return <Modal title="Request stock" onClose={onClose} contained>
    <div className="flex-1 overflow-y-auto p-5 space-y-3">
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Deliver to (my branch)"><select className={inputCls} value={to} onChange={(e) => { setTo(e.target.value); if (e.target.value === from) setFrom(''); setQty({}); }}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        <Field label="Preferred source"><select className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Let manager choose</option>{branches.filter((b) => b.id !== to).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        <Field label="Priority"><select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value)}>{['low', 'normal', 'high', 'urgent'].map((p) => <option key={p} value={p}>{p}</option>)}</select></Field>
      </div>
      <Field label="Reason"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Running low before weekend" /></Field>
      <Field label="Required delivery date"><input className={inputCls} type="date" required value={requiredBy} onChange={e=>setRequiredBy(e.target.value)}/></Field>
      <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${inputCls} pl-9`} placeholder="Search name, generic, SKU or barcode…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="flex flex-wrap gap-2" aria-label="Stock request filters">{(['all', 'low', 'out', 'recommended'] as const).map(value => <button key={value} className={filter === value ? primaryBtn : ghostBtn} onClick={() => setFilter(value)} aria-pressed={filter === value}>{({ all: 'All products', low: 'Low stock', out: 'Out of stock', recommended: 'Recommended' })[value]}</button>)}</div>
      <p className="text-xs text-slate-500">Recommendations refill to your configured minimum after available and confirmed incoming stock. Pending customer requests are informational until confirmed. Source availability is rechecked at approval and dispatch.</p>
      {catalogue.error && <p role="alert" className="text-xs text-rose-700">Unable to verify request stock: {errorText(catalogue.error)}</p>}
      <div className="border border-slate-200 rounded-xl max-h-80 overflow-auto">
        <table className="w-full min-w-[1100px] text-xs"><thead className="sticky top-0 bg-slate-50 text-left"><tr>{['Select', 'Medicine / SKU', 'On hand', 'Reserved / held', 'Available', 'Pending customer orders', 'Minimum', 'Incoming', 'Source available', 'Recommended', 'Requested'].map(title => <th className="p-2" key={title}>{title}</th>)}</tr></thead><tbody>
        {found.map(p => { const n = qty[p.product_id] ?? 0; const suggested = stockRequestNeed(p.available, p.minimum, p.incoming); return <tr key={p.product_id} className="border-t border-slate-100">
          <td className="p-2"><input type="checkbox" aria-label={`Select ${p.name}`} checked={n > 0} onChange={e => setQty({ ...qty, [p.product_id]: e.target.checked ? suggested || 1 : 0 })} /></td>
          <td className="p-2"><b>{p.name} {p.strength}</b><div className="text-slate-500">{[p.generic_name, p.dosage_form, p.sku].filter(Boolean).join(' · ')}</div><div>{p.unit_of_measurement||'Verify unit'}{p.packaging?` · ${p.packaging}`:''}</div></td>
          <td className="p-2">{p.on_hand??'Unavailable'}</td><td className="p-2">{p.reserved??'Unavailable'}</td>
          <td className={`p-2 font-bold ${p.available === 0 ? 'text-rose-600' : p.minimum != null && p.available < p.minimum ? 'text-amber-700' : ''}`}>{p.available}{p.available === 0 && <div>Out of stock</div>}</td>
          <td className="p-2">{p.pending_customer_orders??'Business-wide access required'}</td><td className="p-2">{p.minimum ?? 'Not set'}</td><td className="p-2">{p.incoming}</td><td className="p-2">{p.source_available ?? 'Choose source'}</td><td className="p-2 font-bold text-blue-700">{suggested ?? 'Enter quantity'}</td>
          <td className="p-2"><input type="number" min={0} max={999999} step={1} aria-label={`Quantity of ${p.name}`} className={`${inputCls} !w-24`} value={n || ''} onChange={e => setQty({ ...qty, [p.product_id]: Math.min(999999, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} /></td>
        </tr>; })}</tbody></table>
        {!found.length && <div className="p-3 text-xs text-slate-500">{catalogue.isPending ? 'Verifying stock…' : 'No products match.'}</div>}
      </div>
      <Field label="Notes (optional)"><textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
    </div>
    <div className="shrink-0 border-t border-slate-100 p-4 flex justify-between items-center gap-2">
      <span className="text-xs text-slate-500">{picked.length} product{picked.length === 1 ? '' : 's'} selected</span>
      <div className="flex gap-2"><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy || !to || !requiredBy || !picked.length || !catalogue.isSuccess || catalogue.isFetching} onClick={() => void submit()}>Submit request</button></div>
    </div>
  </Modal>;
}

export function TransferModal({ t, mode, bName, person, branches, products, onClose, onDone }: { t: StockTransfer; mode: 'review' | 'receive' | 'view' | 'resolve'; bName: (id: string | null) => string; person: (id: string | null) => string; branches: Br[]; products: Pr[]; onClose: () => void; onDone: () => void }) {
  const [from, setFrom] = useState(t.from_branch_id ?? '');
  const [appr, setAppr] = useState<Record<string, number>>(() => Object.fromEntries(t.items.map((i) => [i.id, i.requested_qty])));
  const [comments, setComments] = useState<Record<string, string>>({});
  const [discrepancy, setDiscrepancy] = useState(false);
  const [verified, setVerified] = useState<Record<string, number>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const prod = (id: string) => products.find((p) => p.id === id);
  const run = async (fn: () => Promise<unknown>, msg: string) => { setBusy(true); try { await fn(); toast.success(msg); onDone(); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); } };
  return <Modal title={`${t.transfer_number} · ${mode === 'review' ? 'Review request' : mode === 'receive' ? 'Receive stock' : mode === 'resolve' ? 'Independent receipt review' : 'Details'}`} onClose={onClose} contained>
    <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
      <div className="grid sm:grid-cols-4 gap-2 bg-slate-50 rounded-xl p-3">
        <div><span className="text-slate-500">From</span><div className="font-bold">{bName(t.from_branch_id)}</div></div>
        <div><span className="text-slate-500">To</span><div className="font-bold">{bName(t.to_branch_id)}</div></div>
        <div><span className="text-slate-500">Status</span><div className="font-bold">{TRANSFER_STATUS[t.status].label}</div></div>
        <div><span className="text-slate-500">Priority</span><div className="font-bold capitalize">{t.priority}</div></div>
      </div>
      {t.reason && <p><b>Reason:</b> {t.reason}</p>}{t.notes && <p><b>Notes:</b> {t.notes}</p>}
      {t.required_delivery_date&&<p><b>Required delivery:</b> {t.required_delivery_date}</p>}
      {t.receipt_discrepancy && <div className="rounded-xl border border-amber-200 p-3"><b>Reported discrepancy:</b> {t.receipt_discrepancy.note}<ul>{t.receipt_discrepancy.comments.filter(c => c.note).map(c => <li key={c.item_id}>{t.items.find(i => i.id === c.item_id)?.product_name}: {c.note}</li>)}</ul>{t.receipt_discrepancy.resolution_note && <p>Resolution: {t.receipt_discrepancy.resolution_note}</p>}</div>}
      {mode === 'review' && <Field label="Source branch"><select className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Choose…</option>{branches.filter((b) => b.id !== t.to_branch_id).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>}
      <table className="w-full">
        <thead><tr className="text-left text-slate-500 border-b"><th className="py-1.5">Product</th><th>Requested</th>
          {mode === 'review' ? <><th>Requester stock</th><th>Source stock</th><th>After</th><th>Approve</th></> : mode === 'receive' ? <><th>Dispatched quantity (locked)</th><th colSpan={3}>Discrepancy comment</th></> : <><th>Approved</th><th>Dispatched</th><th>Received</th><th>Damaged</th></>}</tr></thead>
        <tbody>{t.items.map((i) => { const p = prod(i.product_id); const src = from && p ? p.stock_by_branch[from] || 0 : 0; const a = appr[i.id] ?? 0;
          return <tr key={i.id} className="border-b border-slate-50 align-top">
            <td className="py-1.5"><div className="font-bold">{i.product_name}</div><div className="text-slate-500">{i.sku}</div>
              {i.batches.map((b, k) => <div key={k} className="text-[10px] text-slate-500">Batch {b.batch_number} · exp {b.expiry_date} · {b.quantity}</div>)}</td>
            <td>{i.requested_qty}</td>
            {mode === 'review' ? <>
              <td>{p ? p.stock_by_branch[t.to_branch_id] || 0 : '—'}</td>
              <td>{from ? src : '—'}</td>
              <td className={from && p && src - a < p.min_stock_level ? 'text-rose-600 font-bold' : ''}>{from ? src - a : '—'}{from && p && src - a < p.min_stock_level && <div className="text-[10px]">Below minimum ({p.min_stock_level})</div>}</td>
              <td><input type="number" min={0} max={i.requested_qty} className={`${inputCls} !w-20`} value={a} onChange={(e) => setAppr({ ...appr, [i.id]: Math.min(i.requested_qty, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} /></td>
            </> : mode === 'receive' ? <>
              <td className="font-bold">{i.dispatched_qty ?? 0}</td>
              <td colSpan={3}><input aria-label={`Comment for ${i.product_name}`} className={inputCls} maxLength={2000} placeholder="Describe missing, damaged or unexpected stock" value={comments[i.id] ?? ''} onChange={e => { setComments({ ...comments, [i.id]: e.target.value }); if (e.target.value.trim()) setDiscrepancy(true); }} /></td>
            </> : <><td>{i.approved_qty ?? '—'}</td><td>{i.dispatched_qty ?? '—'}</td><td>{i.received_qty ?? '—'}</td><td>{i.damaged_qty ?? '—'}{i.note && <div className="text-[10px] text-slate-500">{i.note}</div>}</td></>}
          </tr>; })}</tbody>
      </table>
      {mode === 'resolve' && <div className="rounded-xl border p-3 space-y-3"><p>Independently verify the physical stock. These quantities are audited as a manager resolution. The reporting receiver cannot perform this action. Short stock is recorded as a variance; over-delivery requires a separate dispatch.</p>{t.items.filter(i => (i.dispatched_qty ?? 0)>0).map(i => <Field key={i.id} label={`${i.product_name} · dispatched ${i.dispatched_qty}`}><input type="number" min={0} max={i.dispatched_qty ?? 0} step={1} className={inputCls} value={verified[i.id] ?? ''} aria-label={`Verified accepted quantity for ${i.product_name}`} onChange={e => setVerified({ ...verified, [i.id]: Number(e.target.value) })} /></Field>)}</div>}
      {mode === 'receive' && <div className="rounded-xl border border-amber-200 p-3 space-y-2"><p>Quantities are fixed by the dispatch record. If delivery differs, report it here. Inventory will remain on hold until an authorized manager resolves the discrepancy.</p><label className="flex items-center gap-2"><input type="checkbox" checked={discrepancy} onChange={e => setDiscrepancy(e.target.checked)} /> Delivery differs from the dispatch record</label></div>}
      {mode === 'view' && <div><div className="font-bold mb-1">History</div><ul className="space-y-1">{t.events.map((e, k) => <li key={k} className="text-slate-600"><b className="capitalize">{e.action.replace(/_/g, ' ')}</b> · {person(e.actor_id)} · {formatDateDeterministic(e.created_at)}{e.note ? ` — ${e.note}` : ''}</li>)}</ul>
        {t.decision_note && <p className="mt-1"><b>Review note:</b> {t.decision_note}</p>}{t.receive_note && <p><b>Receiving note:</b> {t.receive_note}</p>}</div>}
      {mode !== 'view' && <Field label={mode === 'review' ? 'Approval / rejection note' : 'Receiving note'}><textarea className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
    </div>
    <div className="shrink-0 border-t border-slate-100 p-4 flex justify-end gap-2">
      <button className={ghostBtn} onClick={onClose}>Close</button>
      {mode === 'review' && <>
        <button className={ghostBtn} disabled={busy} onClick={() => void run(() => StockTransferService.review(t.id, 'reject', null, [], note), 'Request rejected')}><X className="w-3.5 h-3.5" /> Reject</button>
        <button className={primaryBtn} disabled={busy || !from} onClick={() => void run(() => StockTransferService.review(t.id, 'approve', from, t.items.map((i) => ({ item_id: i.id, quantity: appr[i.id] ?? 0 })), note), 'Approved — stock reserved at source')}><Check className="w-3.5 h-3.5" /> Approve</button>
      </>}
      {mode === 'receive' && <button className={primaryBtn} disabled={busy || !!t.receipt_discrepancy&&!t.receipt_discrepancy.resolved_at || (discrepancy && !note.trim() && !Object.values(comments).some(value => value.trim()))} onClick={() => void run(() => discrepancy ? StockTransferService.reportDiscrepancy(t.id, receiptComments(t.items, comments), note) : StockTransferService.receive(t.id, receiptComments(t.items, comments), note), discrepancy ? 'Discrepancy reported — receipt held for review' : 'Received — stock added to your branch')}><PackageCheck className="w-3.5 h-3.5" /> {discrepancy ? 'Report discrepancy' : 'Confirm receipt as dispatched'}</button>}
      {mode === 'resolve' && <button className={primaryBtn} disabled={busy || !note.trim() || t.items.some(i => (i.dispatched_qty ?? 0)>0 && (!Number.isInteger(verified[i.id]) || verified[i.id]!<0 || verified[i.id]!>(i.dispatched_qty ?? 0)))} onClick={() => void run(() => StockTransferService.resolveDiscrepancy(t.id,t.items.filter(i => (i.dispatched_qty ?? 0)>0).map(i => ({ item_id:i.id,received:verified[i.id]!,damaged:0,note:'Independently verified' })),note),'Discrepancy resolved — verified stock received')}>Approve verified receipt</button>}
    </div>
  </Modal>;
}
