import { FinancialReports } from './FinancialReports';
import { BusinessDocumentArchive } from './BusinessDocumentArchive';
import { BusinessDayReport } from './BusinessDayReport';
import { ReportsCenter } from './ReportsCenter';
import { useState } from 'react';
import { localDateAt } from '@/lib/shift-schedule';
import { useQuery } from '@tanstack/react-query';
import { WorkspaceService } from '@/lib/pharmacy-service';
import type { Workspace } from '@/lib/pharmacy-types';
import type { DateRange } from '@/lib/date-range';
import { can } from '@/lib/workspace';
import { DateRangeFilter } from '@/components/dashboard/DateRangeFilter';
import { OverviewAnalytics } from './OverviewAnalytics';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import { useAuth } from '@/hooks/useAuth';
import { useShiftState } from '@/hooks/useShiftState';
import { businessDateRange } from '@/lib/shift-management';

export function SalesReportsTab({ ws, range, onRangeChange, isMounted, actions }: {
  ws: Workspace; range: DateRange | null; onRangeChange: (r: DateRange | null) => void; isMounted: boolean; actions?: React.ReactNode;
}) {
  const pid = ws.id;
  const showFinance = can(ws, 'viewFinance', ws.status);
  const [showDetailedReports, setShowDetailedReports] = useState(false);
  const detailed = showDetailedReports || !showFinance;
  const canSeeStaff = can(ws, 'manageBranches', 'active');
  const { products, batches, branches, branch, setBranch, allowAll, key, queryIds, ready } = useInventoryScope(ws);
  const {user}=useAuth();
  const shiftState=useShiftState(pid,user?.id ?? '',ws.active_branch_id ?? null);
  const reportRange=businessDateRange(range,shiftState.now,shiftState.snapshot?.rules.timezone);
  const { data: allSales = [] } = useQuery({ queryKey: key('sales',branch), queryFn: () => WorkspaceService.getSales(pid,queryIds), enabled: ready && detailed, refetchInterval: 60000 });
  const { data: allExpenses = [] } = useQuery({ queryKey: key('expenses',branch), queryFn: () => WorkspaceService.getExpenses(pid), enabled: detailed && ready && !branch && showFinance && (ws.role === 'owner' || ws.role === 'admin') });
  const { data: staff = [] } = useQuery({ queryKey: ['ws', pid, 'staff'], queryFn: () => WorkspaceService.getStaff(pid), enabled: detailed && canSeeStaff });
  return (
    <div className="space-y-3">
      <BusinessDocumentArchive ws={ws}/>
      {showFinance && !showDetailedReports && <>
        <FinancialReports ws={ws} />
        <details className="rounded-xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer font-semibold">Existing report generator &amp; archive</summary>
        {ready ? <ReportsCenter key={pid} ws={ws} branches={branches} initialDate={reportRange?.from ?? localDateAt(new Date(shiftState.now ?? Date.now()).toISOString(), shiftState.snapshot?.rules.timezone ?? 'Africa/Dar_es_Salaam')} initialEndDate={reportRange?.to ?? localDateAt(new Date(shiftState.now ?? Date.now()).toISOString(), shiftState.snapshot?.rules.timezone ?? 'Africa/Dar_es_Salaam')} initialBranch={branch} /> : <p role="status" className="text-sm text-slate-500">Loading Reports Center…</p>}
        </details>
        <button type="button" className="text-sm font-bold text-blue-600 hover:underline" onClick={() => setShowDetailedReports(true)}>Open detailed sales & inventory reports</button>
      </>}
      {detailed && <>
      {showFinance && <button type="button" className="text-sm font-bold text-blue-600 hover:underline" onClick={() => setShowDetailedReports(false)}>← Back to Reports Center</button>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight">Sales Reports</h1>
          <p className="text-sm text-slate-500">Detailed sales, branch, payment, product and inventory reports with CSV export.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter value={reportRange} onChange={onRangeChange} />
          {actions}
        </div>
      </div>
      {showFinance && ready && <BusinessDayReport ws={ws} branch={branch}/>}
      <OverviewAnalytics ws={ws} range={range} isMounted={isMounted} allSales={allSales} allExpenses={allExpenses} products={products} batches={batches} branches={branches} branchId={branch} onBranchChange={setBranch} allowAll={allowAll} staff={staff} showFinance={showFinance} canSeeStaff={canSeeStaff} />
      </>}
    </div>
  );
}
