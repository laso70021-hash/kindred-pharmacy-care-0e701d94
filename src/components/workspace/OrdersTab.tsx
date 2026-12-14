import { SupplierOperationsTab } from './SupplierOperationsTab';
import { DeliveriesTab } from './DeliveriesTab';
import { CustomerOrdersList } from './CustomerOrdersList';
import { useWorkspaceOrders } from '@/hooks/useSupplierPosOrders';
import { SalesOrderAssignment } from './SalesOrderAssignment';
import { SupplierOperationsService } from '@/lib/supplier-operations-service';
import { hasPermission } from '@/lib/access';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FileText, Check, X, MessageCircle, Phone, MapPin, Mail } from 'lucide-react';
import { WholesaleChat } from './WholesaleChat';
import { QuoteReply, PayQuote } from './QuoteActions';
import { OrderDocument } from './OrderDocument';
import { OrderReceiptReview } from './OrderReceiptReview';
import { NewSupplierOrder } from './NewSupplierOrder';
import { OrderAmendments } from './OrderAmendments';
import { OrderStockFix } from './OrderStockFix';
import { SupplierSaleOrderPanel } from './SupplierSaleOrderPanel';
import { availableOrderDocs, ORDER_DOC_LABEL, type OrderDocType } from '@/lib/order-documents';
import type { Workspace } from '@/lib/pharmacy-types';
import { WholesaleService, type WholesaleOrder } from '@/lib/pharmacy-service';
import { isReadOnly } from '@/lib/workspace';
import { PlanFeatureGate } from './PlanFeatureGate';
import { Button } from '@/components/ui/button';
import { ORDER_FLOW, ORDER_STATUS_LABEL, supplierNextStep, canReceive } from '@/lib/supplier-portal';
import { formatNumber, formatDateDeterministic } from '@/lib/utils';
import { Empty, SectionHeader, primaryBtn, ghostBtn, cardCls, errorText, inputCls } from './ws-ui';
import './orders-focused.css';

const STATUS: Record<WholesaleOrder['status'], { l: string; c: string }> = {
  quote_requested: { l: 'Quote requested', c: 'bg-violet-50 text-violet-700' },
  quoted: { l: 'Quote received', c: 'bg-violet-50 text-violet-700' },
  cancelled: { l: 'Cancelled', c: 'bg-slate-100 text-slate-500' },
  payment_submitted: { l: 'Awaiting supplier', c: 'bg-amber-50 text-amber-700' },
  confirmed: { l: 'Payment confirmed', c: 'bg-indigo-50 text-indigo-700' },
  preparing: { l: 'Preparing', c: 'bg-amber-50 text-amber-700' },
  dispatched: { l: 'Dispatched', c: 'bg-sky-50 text-sky-700' },
  in_transit: { l: 'In transit', c: 'bg-sky-50 text-sky-700' },
  delivered: { l: 'Delivered', c: 'bg-teal-50 text-teal-700' },
  completed: { l: 'Received · stocked', c: 'bg-emerald-50 text-emerald-700' },
  rejected: { l: 'Rejected', c: 'bg-rose-50 text-rose-700' },
};

const orderStatusLabel = (order: WholesaleOrder, side: 'supplier' | 'buyer') => side === 'supplier' && order.status === 'quoted' ? 'Quote sent · awaiting customer' : side === 'supplier' && order.status === 'payment_submitted' ? 'Payment proof received' : order.order_origin === 'supplier' && order.status === 'quoted' ? 'Awaiting customer approval' : STATUS[order.status].l;

export function OrdersTab({ ws, initialSide, initialOrderId, onReturn, lockSide=false, onOrderSelectionChange }: { ws: Workspace; onReturn?:((source:import("@/lib/sales-returns").ReturnSourceLink)=>void)|undefined; initialSide?: 'supplier' | 'buyer'; initialOrderId?:string|undefined; lockSide?:boolean; onOrderSelectionChange?: (selected: boolean) => void }) {
  const [side, setSide] = useState<'supplier' | 'buyer'>(initialSide ?? (ws.business_type === 'supplier' ? 'supplier' : 'buyer'));
  const qc = useQueryClient();
  const { data: orders = [], isLoading,error:ordersError } = useWorkspaceOrders(ws, side);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const readOnly = isReadOnly(ws.status, ws.role) || !!ws.access&&!hasPermission(ws,'procurement.manage',side==='supplier'?null:ws.active_branch_id??null,true);
  const [chat, setChat] = useState<WholesaleOrder | null>(null);
  const [doc, setDoc] = useState<{ o: WholesaleOrder; t: OrderDocType } | null>(null);
  const [receiving, setReceiving] = useState<WholesaleOrder | null>(null);
  const [creating, setCreating] = useState(false);
  const [stockFix,setStockFix]=useState<WholesaleOrder|null>(null);
  const [fulfillment, setFulfillment] = useState(false);
  const [dispatchOrder,setDispatchOrder]=useState<string|undefined>();
  const [dispatchAttempt,setDispatchAttempt]=useState(0);
  const selectionScope = `${ws.id}:${side}:${ws.active_branch_id ?? ''}:${ws.access?.revision ?? ''}`;
  const [selection,setSelection]=useState<{id:string;scope:string}|null>(()=>initialOrderId?{id:initialOrderId,scope:selectionScope}:null);
  const selectedOrder = selection?.scope === selectionScope ? orders.find(order => order.id === selection.id) : undefined;
  const {data:amendments=[],error:amendmentsError,isPending:loadingAmendments}=useQuery({
    queryKey:['wholesale','amendments',ws.id,side,ws.access?.revision,ws.active_branch_id],
    queryFn:()=>WholesaleService.amendments(ws.id,side,ws.active_branch_id),
    enabled: !!selectedOrder && !selectedOrder.supplier_customer_id, refetchInterval:15000
  });
  const visibleOrders = selectedOrder ? [selectedOrder] : [];
  useEffect(()=>{
    if(!selectedOrder || side !== 'supplier')return;
    let active=true;
    void WholesaleService.acknowledgeOrders(ws.id,[selectedOrder]).then(()=>{
      void qc.invalidateQueries({queryKey:['wholesale','incoming-count']});
      void qc.invalidateQueries({queryKey:['wholesale','pos-inbox']});
      void qc.invalidateQueries({queryKey:['notifications']});
    }).catch(error=>{if(active)toast.error(errorText(error));});
    return ()=>{active=false;};
  },[ws.id,side,selectedOrder?.id,selectedOrder?.revision,selectedOrder?.status,qc]);
  useEffect(() => {
    onOrderSelectionChange?.(!!selectedOrder);
  }, [selectedOrder?.id, onOrderSelectionChange]);
  const ids = visibleOrders.map((o) => o.id);
  const { data: events = [], error: timelineError } = useQuery({ queryKey: ['wholesale', 'timeline', ws.id, side, ws.access?.revision, ws.active_branch_id, visibleOrders.map(o => [o.id, o.revision])], queryFn: () => WholesaleService.timeline(ids), enabled: ids.length > 0, refetchInterval:15000 });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['wholesale'] }); void qc.invalidateQueries({ queryKey: ['ws', ws.id] }); };
  const step = async (o: WholesaleOrder, run: () => Promise<void>, ok: string) => {
    setBusy(o.id);
    try { await run(); toast.success(ok); setNotes({ ...notes, [o.id]: '' }); refresh(); } catch (err) { toast.error(errorText(err)); } finally { setBusy(null); }
  };

  const openReceipt = async (path: string) => {
    try { window.open(await WholesaleService.receiptUrl(path), '_blank', 'noopener'); } catch (err) { toast.error(errorText(err)); }
  };
  const review = async (o: WholesaleOrder, d: 'accept' | 'reject') => {
    setBusy(o.id);
    try {
      await WholesaleService.review(o.id, d, notes[o.id] || '');
      toast.success(d === 'accept' ? `Payment confirmed — stock reserved for ${o.buyer_name}.` : 'Order rejected.');
      void qc.invalidateQueries({ queryKey: ['wholesale'] });
      void qc.invalidateQueries({ queryKey: ['ws', ws.id] });
    } catch (err) { toast.error(errorText(err)); if(d==='accept'&&/unreserved|unexpired|not enough.*stock/i.test(errorText(err)))setStockFix(o); } finally { setBusy(null); }
  };

  return (
    <div className={`space-y-4 ${selectedOrder ? 'orders-focused-screen' : ''}`}>
      {ws.business_type === 'supplier' && !selectedOrder && !lockSide && <div className="flex gap-2"><button className={side === 'supplier' ? primaryBtn : ghostBtn} onClick={() => {setSide('supplier');setSelection(null);setFulfillment(false);onOrderSelectionChange?.(false);}}>Customer orders</button><button className={side === 'buyer' ? primaryBtn : ghostBtn} onClick={() => {setSide('buyer');setSelection(null);setFulfillment(false);onOrderSelectionChange?.(false);}}>My purchases</button></div>}
      {selectedOrder&&<button className={`${ghostBtn} orders-focused-back`} onClick={()=>{setSelection(null);setFulfillment(false);setDispatchOrder(undefined);onOrderSelectionChange?.(false);}}>‹ Back to {side==='supplier'?'customer orders':'supplier orders'}</button>}
      {selectedOrder ? (
        <SectionHeader
          title={`Order ${selectedOrder.order_number}`}
          subtitle="Order details, payment, fulfillment and transportation from request to receipt. Updates refresh every 15 seconds."
        />
      ) : side === 'supplier' && (
        <SectionHeader
          title="Sales Orders"
          action={<button className={primaryBtn} disabled={readOnly} onClick={() => setCreating(true)}>Create customer order</button>}
          subtitle={`${ws.name} · New orders include pharmacy quote requests and payments awaiting review.`}
        />
      )}
      {(ordersError||amendmentsError||timelineError)&&<p role="alert">{errorText(ordersError??amendmentsError??timelineError)} <button className={ghostBtn} onClick={refresh}>Reload orders</button></p>}
      {!isLoading && (!ordersError || orders.length > 0) && <CustomerOrdersList side={side} key={selectionScope} orders={orders} hidden={!!selectedOrder} onView={id=>{setSelection({id,scope:selectionScope});setFulfillment(false);setDispatchOrder(undefined);onOrderSelectionChange?.(true);}} statusLabel={order=>orderStatusLabel(order,side)}/>}
      {isLoading ? <Empty>Loading orders…</Empty> : visibleOrders.map((o) => {
        const supplier = {
          name: o.supplier_name,
          contact: o.supplier_contact,
          address: [o.supplier_address, o.supplier_city].filter(Boolean).join(', '),
          phone: o.supplier_phone,
          email: o.supplier_email,
        };
        const customer = {
          name: o.buyer_name,
          contact: o.buyer_contact || o.contact_name,
          address: [o.buyer_address, o.buyer_city].filter(Boolean).join(', '),
          phone: o.buyer_phone || o.contact_phone,
          email: o.buyer_email,
        };
        const from = side === 'supplier' ? supplier : customer;
        const to = side === 'supplier' ? customer : supplier;
        return (
        <div key={o.id} className={`${cardCls} p-4 space-y-3 orders-focused-detail`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              {onReturn&&['delivered','completed'].includes(o.status)&&<button className={ghostBtn} onClick={()=>onReturn({channel:'wholesale',id:o.id})}>Sales return / return history</button>}
              <div className="font-black text-sm">{o.order_number} · {side === 'supplier' ? o.buyer_name : o.supplier_name}</div>
              <div className="text-[11px] text-slate-500">{formatDateDeterministic(o.created_at)} · deliver to {o.branch_name}</div>
            </div>
            <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${STATUS[o.status].c}`}>{orderStatusLabel(o,side)}</span>
          </div>
          {side==='supplier'&&!o.supplier_customer_id&&['quote_requested','quoted','payment_submitted'].includes(o.status)&&<SalesOrderAssignment ws={ws} order={o.id}/>}
          {ORDER_FLOW.includes(o.status as never) && (() => {
            const at = ORDER_FLOW.indexOf(o.status as never);
            const ev = events.filter((e) => e.order_id === o.id);
            return <div className="flex items-start overflow-x-auto pb-1">{ORDER_FLOW.map((st, i) => {
              const e = ev.find((x) => x.status === st);
              return <div key={st} className="flex-1 min-w-[72px] flex flex-col items-center text-center relative">
                {i > 0 && <span className={`absolute top-2.5 right-1/2 w-full h-0.5 ${i <= at ? 'bg-blue-600' : 'bg-slate-200'}`} />}
                <span className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${i <= at ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'}`}>{i < at || o.status === 'completed' ? '✓' : i + 1}</span>
                <span className={`text-[10px] mt-1 font-bold ${i <= at ? 'text-slate-800' : 'text-slate-400'}`}>{ORDER_STATUS_LABEL[st]}</span>
                {e && <span className="text-[9px] text-slate-400">{formatDateDeterministic(e.created_at)}</span>}
              </div>;
            })}</div>;
          })()}
          <details><summary className="text-xs font-bold">Order status history</summary>
            <ul className="max-h-64 overflow-auto text-xs space-y-2 mt-2" aria-label={`Status history for ${o.order_number}`}>
              {events.filter(e => e.order_id === o.id).map((e,k) => <li key={k}><b>{ORDER_STATUS_LABEL[e.status] ?? e.status}</b> · {formatDateDeterministic(e.created_at)}{e.note && <p>{e.note}</p>}</li>)}
            </ul>
          </details>
          <ul className="text-xs divide-y divide-slate-100">{o.items.map((i, k) => (
            <li key={k} className="flex justify-between py-1"><span>{i.quantity} × {i.product_name} @ {formatNumber(i.unit_price)}</span><span className="font-bold">{formatNumber(i.total_price)}</span></li>))}</ul>
          <div className="grid sm:grid-cols-3 gap-2 text-xs bg-slate-50 rounded-xl p-3">
            <div><span className="text-slate-500">Total</span><div className="font-black">TZS {formatNumber(o.total_amount)}</div></div>
            <div><span className="text-slate-500">{o.payment_method.toUpperCase()} reference</span><div className="font-bold font-mono">{o.payment_reference || '—'}</div></div>
            <div><span className="text-slate-500">Receipt</span><div>{o.receipt_path ? <button className="text-blue-600 font-bold inline-flex items-center gap-1" onClick={() => openReceipt(o.receipt_path!)}><FileText className="w-3.5 h-3.5" />View</button> : '—'}</div></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2" aria-label="Order businesses">
            <div className="sm:col-span-2 text-xs font-bold text-blue-700">
              FROM {from.name} → TO {to.name}
            </div>
            {[{ party: from, label: side === 'supplier' ? 'From · Supplier' : 'From · Customer' },
              { party: to, label: side === 'supplier' ? 'To · Customer' : 'To · Supplier' }].map(({ party, label }) => (
              <section key={label} className="rounded-xl border border-slate-200 bg-blue-50/50 p-3 space-y-1.5">
                <div className="text-[10px] uppercase font-bold tracking-wide text-slate-500">{label}</div>
                <div className="font-black text-slate-900">{party.name}</div>
                {party.contact && <div className="text-xs text-slate-600">Contact · {party.contact}</div>}
                <div className="text-xs text-slate-600 inline-flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                  {party.address || 'Business address not provided'}
                </div>
                {party.phone && <a href={`tel:${party.phone}`} className="flex items-center gap-1.5 text-xs text-blue-700"><Phone className="h-3 w-3" />{party.phone}</a>}
                {party.email && <a href={`mailto:${party.email}`} className="flex items-center gap-1.5 text-xs text-blue-700 break-all"><Mail className="h-3 w-3 shrink-0" />{party.email}</a>}
              </section>
            ))}
          </div>
          {(o.contact_phone || o.delivery_address) && (
            <div className="text-xs bg-blue-50/60 rounded-xl p-3 space-y-0.5">
              <div className="font-bold text-slate-700">Delivery details{side === 'supplier' && (o.contact_name || o.buyer_name) ? ` · ${o.contact_name || o.buyer_name}` : ''}</div>
              {o.contact_phone && <a href={`tel:${o.contact_phone}`} className="inline-flex items-center gap-1 text-blue-700 font-semibold mr-3"><Phone className="w-3 h-3" />{o.contact_phone}</a>}
              {o.delivery_address && <span className="inline-flex items-center gap-1 text-slate-600"><MapPin className="w-3 h-3" />{o.delivery_address}</span>}
              {o.delivery_note && <div className="text-slate-500">Note: {o.delivery_note}</div>}
            </div>)}
          <div className="flex flex-wrap gap-2">
            {!!o.buyer_pharmacy_id&&<button className={ghostBtn} onClick={() => setChat(o)}><MessageCircle className="w-3.5 h-3.5" /> Chat about this order</button>}
            {availableOrderDocs(o.status).filter(t=>!o.supplier_customer_id||t==='delivery_note').map((t) => <button key={t} className={ghostBtn} onClick={() => setDoc({ o, t })}><FileText className="w-3.5 h-3.5" /> {ORDER_DOC_LABEL[t]}</button>)}
          </div>
          {o.supplier_note && <p className="text-xs text-slate-600">Supplier note: {o.supplier_note}</p>}
          {!o.supplier_customer_id && loadingAmendments && <p role="status" className="text-xs text-slate-500">Checking order changes…</p>}
          {o.supplier_customer_id?<SupplierSaleOrderPanel ws={ws} order={o} side={side} disabled={readOnly} onDone={refresh}/>:<OrderAmendments order={o} side={side} amendments={amendments.filter(a=>a.order_id===o.id)} disabled={readOnly||loadingAmendments||!!amendmentsError} onDone={refresh}/>}
          {!o.supplier_customer_id&&o.order_origin === 'supplier' && o.status === 'quoted' && <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-800">Created by the supplier. The customer must approve and submit payment proof before supplier confirmation and fulfillment can begin.</p>}
          {side === 'supplier' && o.status === 'payment_submitted' && (
            <div className="flex flex-col sm:flex-row gap-2">
              <input className={inputCls} placeholder="Note to pharmacy (optional)" value={notes[o.id] || ''} onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })} />
              <button className={primaryBtn} disabled={busy === o.id || readOnly} onClick={() => review(o, 'accept')}><Check className="w-3.5 h-3.5" /> Accept & confirm</button>
              <button className={ghostBtn} disabled={busy === o.id || readOnly} onClick={() => review(o, 'reject')}><X className="w-3.5 h-3.5" /> Reject</button>
              <button className={ghostBtn} disabled={busy === o.id || readOnly} onClick={()=>setStockFix(o)}>Fix stock shortages</button>
            </div>)}
          {!o.supplier_customer_id&&side === 'supplier' && (o.status === 'quote_requested' || o.status === 'quoted') && <QuoteReply key={`${o.id}:${o.revision}`} order={o} disabled={readOnly||loadingAmendments||!!amendmentsError||amendments.some(a=>a.order_id===o.id&&a.status==='pending')} onDone={refresh} />}
          {!o.supplier_customer_id&&side === 'buyer' && (o.status === 'quote_requested' || o.status === 'quoted') && <PayQuote key={`${o.id}:${o.revision}`} order={o} disabled={readOnly||loadingAmendments||!!amendmentsError||amendments.some(a=>a.order_id===o.id&&a.status==='pending')} onDone={refresh} />}
          {side === 'supplier' && supplierNextStep(o.status) && (
            <PlanFeatureGate ws={ws} feature="delivery">
            <div className="flex flex-col sm:flex-row gap-2">
              {!['dispatched','in_transit'].includes(o.status)&&<input className={inputCls} placeholder="Note e.g. rider name, tracking (optional)" value={notes[o.id] || ''} onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })} />}
              {o.status==='preparing' ? <Button disabled={busy===o.id||readOnly} onClick={()=>void step(o,async()=>{
                if(ws.role==='owner'||ws.role==='admin')await SupplierOperationsService.confirmPacking(o.id);
                setDispatchOrder(o.id);setDispatchAttempt(a=>a+1);setFulfillment(true);
              },'Ready for driver assignment.')}>
                {ws.role==='owner'||ws.role==='admin'?'Confirm checked & packed, then dispatch':'Review shipment & dispatch'}
              </Button> : ['dispatched','in_transit'].includes(o.status) ? <a className={ghostBtn} href={`#transportation-${o.id}`}>View transportation</a> : <Button disabled={busy === o.id || readOnly} onClick={() => { const n = supplierNextStep(o.status); if (!n) return; void step(o, () => WholesaleService.advance(o.id, n, notes[o.id] || ''), `Order marked ${ORDER_STATUS_LABEL[n]?.toLowerCase()}.`); }}>
                <Check className="w-3.5 h-3.5" /> Mark {ORDER_STATUS_LABEL[supplierNextStep(o.status) ?? '']?.toLowerCase()}</Button>}
            </div></PlanFeatureGate>)}
          {side === 'buyer' && canReceive(o.status) && (
            <div className="flex flex-col sm:flex-row gap-2">
              <input className={inputCls} placeholder="Receiving note (optional)" value={notes[o.id] || ''} onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })} />
              <button className={primaryBtn} disabled={busy === o.id || isReadOnly(ws.status, ws.role) || !hasPermission(ws, 'procurement.receive', o.branch_id, true)} onClick={() => setReceiving(o)}>
                <Check className="w-3.5 h-3.5" /> Review delivery & receive</button>
            </div>)}
          {side==='supplier'&&<section id={`transportation-${o.id}`} aria-label="Order fulfillment and transportation" className="border-t pt-4 space-y-4">
            <h3 className="font-bold">Fulfillment & transportation</h3>
            <button className={ghostBtn} onClick={()=>setFulfillment(value=>!value)}>{fulfillment?'Hide fulfillment & quality':'Fulfillment, quality & dispatch'}</button>
            {fulfillment&&<SupplierOperationsTab key={`${o.id}:${dispatchAttempt}`} ws={ws} orderId={o.id} orderNumber={o.order_number} {...(dispatchOrder===o.id?{initialDispatchOrder:dispatchOrder}:{})}/>}
            <DeliveriesTab ws={ws} orderId={o.id}/>
          </section>}
        </div>
      );})}
      {chat && <WholesaleChat buyerId={chat.buyer_pharmacy_id} supplierId={chat.supplier_id} side={side} myName={ws.name}
        partnerName={side === 'supplier' ? chat.buyer_name : chat.supplier_name} orderRef={chat.order_number} onClose={() => setChat(null)} />}
      {doc && <OrderDocument order={doc.o} type={doc.t} onClose={() => setDoc(null)} />}
      {receiving && <OrderReceiptReview order={receiving} onClose={() => setReceiving(null)} onDone={refresh} />}
      {creating && <NewSupplierOrder ws={ws} onClose={() => setCreating(false)} onDone={refresh} />}
      {stockFix&&<OrderStockFix order={stockFix} onClose={()=>setStockFix(null)} onChanged={refresh} onDiscuss={()=>{setChat(stockFix);setStockFix(null);}}/>}
    </div>
  );
}
