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
  const [showReportBuilder, setShowReportBuilder] = useState(false);
  const detailed = !showFinance || !showReportBuilder;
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
      {showFinance && showReportBuilder ? (
        <>
          <button type="button" className="text-sm font-bold text-blue-600 hover:underline" onClick={() => setShowReportBuilder(false)}>← Back to analytics</button>
          {ready ? <ReportsCenter key={pid} ws={ws} branches={branches} initialDate={reportRange?.from ?? localDateAt(new Date(shiftState.now ?? Date.now()).toISOString(), shiftState.snapshot?.rules.timezone ?? 'Africa/Dar_es_Salaam')} initialEndDate={reportRange?.to ?? localDateAt(new Date(shiftState.now ?? Date.now()).toISOString(), shiftState.snapshot?.rules.timezone ?? 'Africa/Dar_es_Salaam')} initialBranch={branch} /> : <p role="status" className="text-sm text-slate-500">Loading report builder…</p>}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-xl font-black text-slate-900 tracking-tight">Reports &amp; Analytics</h1>
              <p className="text-sm text-slate-500">Explore sales, branches, products, payments and stock for the selected period.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DateRangeFilter value={reportRange} onChange={onRangeChange} />
              {actions}
              {showFinance && <button type="button" className="px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700" onClick={() => setShowReportBuilder(true)}>Generate report</button>}
            </div>
          </div>
          {showFinance && ready && <BusinessDayReport ws={ws} branch={branch}/>}
          <OverviewAnalytics ws={ws} range={range} isMounted={isMounted} allSales={allSales} allExpenses={allExpenses} products={products} batches={batches} branches={branches} branchId={branch} onBranchChange={setBranch} allowAll={allowAll} staff={staff} showFinance={showFinance} canSeeStaff={canSeeStaff} />
        </>
      )}
    </div>
  );
}
