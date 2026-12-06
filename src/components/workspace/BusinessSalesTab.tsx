import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Temporal } from '@js-temporal/polyfill';
import { useAuth } from '@/hooks/useAuth';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import { BusinessHoursService, DailyDashboardService } from '@/lib/pharmacy-service';
import type { Workspace } from '@/lib/pharmacy-types';
import type { DateRange } from '@/lib/date-range';
import { DateRangeFilter } from '@/components/dashboard/DateRangeFilter';
import { InventoryBranchSelect } from './InventoryBranchSelect';
import { formatNumber } from '@/lib/utils';
import './business-dashboard.css';

/** Shared sales ledger; native SQL enforces the business, branch and actor scope. */
export function BusinessSalesTab({ws,range,onRangeChange}:{ws:Workspace;range:DateRange|null;onRangeChange:(value:DateRange|null)=>void}) {
  const supplier=ws.business_type==='supplier';
  const qc=useQueryClient();
  const {user}=useAuth();
  const scope=useInventoryScope(ws,false,false);
  const clock=useQuery({queryKey:scope.key('business-hours'),queryFn:()=>BusinessHoursService.load(ws.id),enabled:scope.ready});
  const timezone=clock.data?.configuration.timezone??'Africa/Dar_es_Salaam';
  const midnight=(day:string)=>Temporal.PlainDate.from(day).toZonedDateTime(timezone).toInstant().toString();
  const period={day:range?.from??'1900-01-01',start:midnight(range?.from??'1900-01-01'),end:midnight(Temporal.PlainDate.from(range?.to??'2099-12-31').add({days:1}).toString()),timezone,endTimezone:timezone};
  const query=useQuery({queryKey:[...scope.key('business-sales-v2',scope.branch),period.start,period.end],queryFn:()=>DailyDashboardService.load(ws,user!.id,scope.branch||null,scope.queryIds,period,{includeCosts:false}),enabled:scope.ready&&!!user&&clock.isSuccess,retry:false,refetchInterval:60000});
  const sales=[...(query.data?.sales??[])].sort((a,b)=>b.at.localeCompare(a.at));
  const total=sales.reduce((sum,row)=>sum+row.total,0);
  const money=(amount:number)=>`TZS ${formatNumber(amount)}`;
  return <div className="business-dashboard">
    <header className="bd-heading"><div><h1>Sales</h1><p className="bd-sub">{supplier?'Confirmed wholesale orders and POS sales. Warehouse selection filters POS sales; wholesale orders cover the supplier business.':'Recorded POS sales and payments for the selected branch and dates.'}</p></div><div className="bd-controls"><InventoryBranchSelect branches={scope.branches} value={scope.branch} onChange={scope.setBranch} allowAll={scope.allowAll}/><DateRangeFilter value={range} onChange={onRangeChange}/></div></header>
    {query.isError||clock.isError||scope.error?<section className="bd-card" role="alert"><p>Sales could not be loaded. {query.error?.message??clock.error?.message??String(scope.error??'')}</p><button className="bd-button" onClick={()=>{void qc.refetchQueries({queryKey:scope.key('branches')});void clock.refetch();void query.refetch();}}>Try again</button></section>:!scope.ready||query.isPending?<p role="status" className="flex items-center gap-2"><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-blue-600 motion-reduce:animate-none"/>Loading sales…</p>:query.data?.salesAllowed!==true?<p role="alert">Sales history requires permission in the selected business and location.</p>:<>
      <div className="bd-kpis"><section className="bd-card bd-kpi"><span>Sales</span><strong>{money(total)}</strong><small>{sales.length} transactions</small></section><section className="bd-card bd-kpi"><span>Payments recorded</span><strong>{money((query.data?.payments??[]).reduce((sum,row)=>sum+row.amount,0))}</strong><small>{supplier?'POS payments and confirmed order payments':'Recorded POS payments'}</small></section></div>
      <section className="bd-card"><div className="bd-table-scroll"><table className="bd-table"><thead><tr><th>Invoice / order</th><th>Channel</th><th>Date</th><th>Products</th><th>Payment</th><th>Status</th><th>Total (TZS)</th></tr></thead><tbody>{sales.map(row=><tr key={row.id}><td>{row.number}</td><td>{row.channel==='wholesale'?'Wholesale':'POS'}</td><td>{new Date(row.at).toLocaleString('en-GB',{timeZone:timezone})}</td><td>{row.items.map(item=>`${item.quantity} × ${item.name??'Product'}`).join(', ')}</td><td>{row.method}</td><td>{row.status}</td><td>{formatNumber(row.total)}</td></tr>)}</tbody></table>{!sales.length&&<p className="bd-empty">No sales in this period.</p>}</div></section>
    </>}
  </div>;
}
