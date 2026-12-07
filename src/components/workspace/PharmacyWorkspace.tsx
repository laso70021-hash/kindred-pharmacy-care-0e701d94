import { ModuleSkeleton } from '@/components/common/ModuleSkeleton';
const PrescriptionCaptureLedger = lazy(() => import('./PrescriptionCaptureLedger').then(m => ({default:m.PrescriptionCaptureLedger})));
const DailyWorkspaceDashboard = lazy(() => import('./DailyWorkspaceDashboard').then(m => ({default:m.DailyWorkspaceDashboard})));
const BusinessDashboard = lazy(() => import('./BusinessDashboard').then(m => ({default:m.BusinessDashboard})));
const ProcurementTab = lazy(() => import('./ProcurementTab').then(m => ({default:m.ProcurementTab})));
import type { ProcurementDraftLine } from '@/lib/procurement';
import { BusinessBilling } from '@/components/account/BusinessBilling';
import { TrialCountdownBadge } from './TrialCountdownBadge';
import {useWorkspaceSubscription} from '@/hooks/useWorkspaceSubscription';
import {WorkspaceSubscriptionCheckout} from './WorkspaceSubscriptionCheckout';
import {WorkspaceAccessFrame} from './WorkspaceAccessFrame';
const BusinessSettings = lazy(() => import('./BusinessSettings').then(m => ({default:m.BusinessSettings})));
import { BusinessOperatingStatus } from './BusinessOperatingStatus';
import { canManageSubscription } from '@/lib/dashboard-roles';
import { AccessService } from '@/lib/access-service';
import { SubscriptionBanner } from '@/components/account/SubscriptionBanner';
import { MobileNavigation } from '@/components/common/MobileNavigation';
import { PlanFeatureGate } from './PlanFeatureGate';
const RecordsTab = lazy(() => import('./RecordsTab').then(m => ({default:m.RecordsTab})));
const AIReportsTab = lazy(() => import('./AIReportsTab').then(m => ({default:m.AIReportsTab})));
const SalesReportsTab = lazy(() => import('./SalesReportsTab').then(m => ({default:m.SalesReportsTab})));
const ImportsTab = lazy(() => import('./BulkImportTab').then(m => ({default:m.BulkImportTab})));
import { BRAND } from '@/lib/brand';
import { useAuth } from '@/hooks/useAuth';
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from '@tanstack/react-router';
import { LayoutDashboard, GitBranch, Users2, Boxes, DollarSign, LogOut, AlertTriangle, ShoppingCart, ClipboardList, Store, Pill, Clock, FileText, BarChart3, PanelLeftClose, PanelLeftOpen, UserRound } from 'lucide-react';
import type { Workspace } from '@/lib/pharmacy-types';
import { can, canOrderStock, isReadOnly, roleLabel, STAFF_ROLES, type WorkspaceRole } from '@/lib/workspace';
import { STATUS_LABELS, expiryReminder } from '@/lib/billing';
import { NotificationBell, type ExtraNotice } from '@/components/common/NotificationBell';
import { ReportButton } from './ReportButton';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BrandingService } from '@/lib/pharmacy-service';
import { toast } from 'sonner';
import { presetRange, type DateRange } from '@/lib/date-range';
import { DateRangeFilter } from '@/components/dashboard/DateRangeFilter';
import { OverviewTab } from './OverviewTab';
const BranchesTab = lazy(() => import('./BranchesTab').then(m => ({default:m.BranchesTab})));
const StaffTab = lazy(() => import('./StaffTab').then(m => ({default:m.StaffTab})));
const InventoryTab = lazy(() => import('./InventoryTab').then(m => ({default:m.InventoryTab})));
const ExpensesTab = lazy(() => import('./ExpensesTab').then(m => ({default:m.ExpensesTab})));
const MarketplaceTab = lazy(() => import('./MarketplaceTab').then(m => ({default:m.MarketplaceTab})));
const OrdersTab = lazy(() => import('./OrdersTab').then(m => ({default:m.OrdersTab})));
const PosTab = lazy(() => import('./PosTab').then(m => ({default:m.PosTab})));
const BusinessSalesTab = lazy(() => import('./BusinessSalesTab').then(m => ({default:m.BusinessSalesTab})));
import { dailyCapabilities } from '@/lib/daily-dashboard';
const DispenserTab = lazy(() => import('./DispenserTab').then(m => ({default:m.DispenserTab})));
const ShiftsTab = lazy(() => import('./ShiftsTab').then(m => ({default:m.ShiftsTab})));
import { ShiftReminders, ShiftHeaderWidget } from './ShiftControl';
const DocumentsTab = lazy(() => import('./DocumentsTab').then(m => ({default:m.DocumentsTab})));
const StockAlertsTab = lazy(() => import('./StockAlertsTab').then(m => ({default:m.StockAlertsTab})));
import { RoleHome } from './RoleHome';
const CovloTab = lazy(() => import('./CovloTab').then(m => ({default:m.CovloTab})));
import { CovloBubble } from './CovloBubble';
const MarketDemandTab = lazy(() => import('./MarketDemandTab').then(m => ({default:m.MarketDemandTab})));
const DeliveriesTab = lazy(() => import('./DeliveriesTab').then(m => ({default:m.DeliveriesTab})));
const TransfersTab = lazy(() => import('./TransfersTab').then(m => ({default:m.TransfersTab})));
import { ArrowRightLeft } from 'lucide-react';
import { Truck } from 'lucide-react';
import { TrendingUp } from 'lucide-react';
import { Bot } from 'lucide-react';
const InventoryAvailability=lazy(()=>import('./SupplierPortal').then(m=>({default:m.InventoryAvailability})));
const SupplierPayments=lazy(()=>import('./SupplierPortal').then(m=>({default:m.SupplierPayments})));
const SupplierReports=lazy(()=>import('./SupplierPortal').then(m=>({default:m.SupplierReports})));
const SupplierNotifications=lazy(()=>import('./SupplierPortal').then(m=>({default:m.SupplierNotifications})));
const SupplierMessages=lazy(()=>import('./SupplierPortal').then(m=>({default:m.SupplierMessages})));
import { Bell, MessageCircle, Wallet, Layers, Upload, Settings as SettingsIcon } from 'lucide-react';
import { homeFor } from '@/lib/role-home';
import type { RestockPrefill } from '@/lib/supplier-match';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import { InventoryBranchSelect } from './InventoryBranchSelect';
import { hasPermission, hasCovloAccess } from '@/lib/access';
import { accessibleWorkspaceTab } from '@/lib/workspace-navigation';
import { WorkspaceModuleBoundary } from './WorkspaceModuleBoundary';

const sub = () => () => {};

export function PharmacyWorkspace({ ws: realWs, all, userId, onSwitch, onSignOut }: { ws: Workspace; all: Workspace[]; userId: string; onSwitch: (id: string) => void; onSignOut: () => void }) {
  realWs=useWorkspaceSubscription(realWs);
  const [checkoutOpen,setCheckoutOpen]=useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [viewAs, setViewAs] = useState<WorkspaceRole | null>(null);
  const scope=useInventoryScope(realWs,false,false);
  const {data: previewProfiles=[]}=useQuery({queryKey:['access-profiles',realWs.id],queryFn:()=>AccessService.profiles(realWs.id),enabled:realWs.role==='owner'||realWs.role==='admin'});
  const previewProfile=previewProfiles.find(p=>p.is_default&&p.legacy_role===viewAs);
  const ws: Workspace = { ...realWs, ...(viewAs?{role:viewAs,access:{permissions:previewProfile?.permissions??[],branch_permissions:{},organization_access:false,profile_name:previewProfile?.name??roleLabel(viewAs),revision:`preview-${viewAs}-${realWs.access?.revision??''}`}}:{}), active_branch_id:scope.branch||null };
  const canPreview = realWs.role === 'owner' || realWs.role === 'admin';
  const userMode = ws.role !== 'owner' && ws.role !== 'admin';
  const isMounted = useSyncExternalStore(sub, () => true, () => false);
  const [tab, setTabRaw] = useState('overview');
  const [ordersSide, setOrdersSide] = useState<'buyer' | 'supplier' | undefined>(undefined);
  useEffect(() => { const open = () => { if (window.location.hash.startsWith('#shifts/')) setTabRaw('shifts'); else if (window.location.hash === '#settings/business-hours') setTabRaw('settings'); }; open(); window.addEventListener('hashchange',open); return () => window.removeEventListener('hashchange',open); }, []);
  const [alertView, setAlertView] = useState<'restock' | 'expiry'>('restock');
  const setTab = (t: string) => { if (t.startsWith('stock-alerts')) { setAlertView(t.endsWith(':expiry') ? 'expiry' : 'restock'); setTabRaw('stock-alerts'); } else setTabRaw(t); };
  const [prefill, setPrefill] = useState<RestockPrefill | null>(null);
  const [purchaseSeed, setPurchaseSeed] = useState<ProcurementDraftLine[] | null>(null);
  const [rxSeed, setRxSeed] = useState<import('@/lib/pharmacy-service').RxItem[] | null>(null);
  const [range, setRange] = useState<DateRange | null>(null);
  useEffect(() => setRange(presetRange('last30')), []);
  const readOnly = isReadOnly(ws.status, ws.role);
  const qc = useQueryClient();
  const { profile } = useAuth();
  const { data: logo } = useQuery({ queryKey: ['logo', ws.id], queryFn: () => BrandingService.getLogoUrl(ws.id) });
  const uploadLogo = async (f: File | undefined) => {
    if (!f) return;
    try { await BrandingService.uploadLogo(ws.id, f); toast.success('Logo updated'); void qc.invalidateQueries({ queryKey: ['logo', ws.id] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Upload failed'); }
  };
  const rem = isMounted && ws.role === 'owner' ? expiryReminder(ws.status === 'trial' ? ws.trial_ends_at : ws.subscription_ends_at) : null;
  const extra: ExtraNotice[] = rem ? [{ id: 'expiry', kind: 'warning', link: '/account',
    title: rem.level === 'expired' ? 'Your account has expired' : `Your ${ws.status === 'trial' ? 'free trial' : 'yearly plan'} ends in ${rem.days} day${rem.days === 1 ? '' : 's'}`,
    body: 'Pay the yearly plan to keep using every feature.' }] : [];
  const modulePermissions:Record<string,string>={overview:'dashboard.view',covlo:'ai.use',demand:'reports.view',orders:'procurement.view',inventory:'inventory.view',imports:'products.import',availability:'inventory.view','rx-capture':'documents.view',invoices:'documents.view',payments:'reports.finance',notifications:'dashboard.view',reports:'reports.view','ai-reports':'settings.manage',messages:'procurement.view',staff:'staff.view',transfers:'inventory.transfer',branches:'branches.view',shifts:'shifts.view',settings:'settings.manage',pos:'sales.pos',rx:'prescriptions.view',documents:'documents.view','stock-alerts':'inventory.alerts',categories:'products.edit',restock:'procurement.manage',suppliers:'suppliers.view',deliveries:'deliveries.view',expenses:'reports.finance','sales-reports':'sales.history'};
  const permittedModule=(item:{id:string;show:boolean})=>{
    if(item.id==='purchase-orders')return hasPermission(ws,'procurement.manage',ws.active_branch_id??null);
    if(item.id==='rx-capture')return (ws.role==='owner'||ws.role==='admin')&&hasPermission(ws,'documents.view',ws.active_branch_id??null);
    if(item.id==='billing')return ws.role==='owner';
    if(item.id==='sales-reports')return dailyCapabilities(ws,ws.active_branch_id??null).sales;
    if(item.id==='covlo')return hasCovloAccess(ws);
    if(!ws.access)return item.show;
    const organization=['settings','expenses','ai-reports'].includes(item.id)||ws.business_type==='supplier'&&['orders','payments','reports','messages','invoices','demand'].includes(item.id);
    return hasPermission(ws,modulePermissions[item.id]??'dashboard.view',organization?null:ws.active_branch_id??null);
  };

  const supplierNav = [
    { s: 'Supplier Portal', id: 'pos', label: 'Cashier (POS)', Icon: Store, show: can(ws, 'sell', 'active') },
    { s: 'Supplier Portal', id: 'sales-reports', label: 'Sales', Icon: BarChart3, show: can(ws, 'viewFinance', 'active') },
    {s:'Supplier Portal',id:'rx-capture',label:'Prescription ledger',Icon:Pill,show:ws.role==='owner'||ws.role==='admin'},
    { s: 'Supplier Portal', id: 'overview', label: 'Dashboard', Icon: LayoutDashboard, show: true },
    { s: 'Supplier Portal', id: 'covlo', label: 'Covlo AI', Icon: Bot, show: true },
    { s: 'Supplier Portal', id: 'demand', label: 'Market Demand', Icon: TrendingUp, show: true },
    { s: 'Supplier Portal', id: 'orders', label: 'Purchase Orders', Icon: ShoppingCart, show: true },
    { s: 'Supplier Portal', id: 'purchase-orders', label: 'Purchase approvals', Icon: ClipboardList, show: true },
    { s: 'Supplier Portal', id: 'inventory', label: 'Product Catalogue', Icon: Boxes, show: true },
    { s: 'Supplier Portal', id: 'imports', label: 'Bulk Import', Icon: Upload, show: can(ws, 'manageStock', 'active') },
    { s: 'Supplier Portal', id: 'availability', label: 'Inventory Availability', Icon: Layers, show: true },
    { s: 'Supplier Portal', id: 'invoices', label: 'Invoices', Icon: FileText, show: true },
    { s: 'Supplier Portal', id: 'payments', label: 'Payments', Icon: Wallet, show: can(ws, 'viewFinance', ws.status) },
    { s: 'Supplier Portal', id: 'notifications', label: 'Notifications', Icon: Bell, show: true },
    { s: 'Supplier Portal', id: 'reports', label: 'Reports', Icon: BarChart3, show: can(ws, 'viewFinance', ws.status) },
    { s: 'Supplier Portal', id: 'ai-reports', label: 'AI Email Reports', Icon: ClipboardList, show: ws.role === 'owner' || ws.role === 'admin' },
    { s: 'Supplier Portal', id: 'messages', label: 'Messages', Icon: MessageCircle, show: true },
    { s: 'Team', id: 'staff', label: 'Staff & Roles', Icon: Users2, show: can(ws, 'manageBranches', 'active') },
    { s: 'Supplier Portal', id: 'transfers', label: 'Stock Transfers', Icon: ArrowRightLeft, show: ws.role !== 'delivery_rider' },
    { s: 'Team', id: 'branches', label: 'Warehouses', Icon: GitBranch, show: true },
    { s: 'Team', id: 'shifts', label: 'Shifts', Icon: Clock, show: true },
    { s: 'Supplier Portal', id: 'deliveries', label: 'Deliveries & Tracking', Icon: Truck, show: true },
    { s: 'Team', id: 'billing', label: 'Billing & Subscription', Icon: DollarSign, show: ws.role === 'owner' },
    { s: 'Team', id: 'settings', label: 'Settings', Icon: SettingsIcon, show: ws.role === 'owner' || ws.role === 'admin' },
  ].filter(permittedModule);

  const pharmacyNav = [
    { s: 'Main', id: 'overview', label: homeFor(ws.role) === 'business' ? 'Overview' : 'My Dashboard', Icon: LayoutDashboard, show: true },
    { s: 'Main', id: 'covlo', label: 'Covlo AI', Icon: Bot, show: true },
    { s: 'Main', id: 'pos', label: 'Cashier (POS)', Icon: Store, show: ws.business_type === 'pharmacy' && can(ws, 'sell', 'active') },
    { s: 'Main', id: 'sales-reports', label: 'Sales', Icon: BarChart3, show: true },
    { s: 'Main', id: 'rx', label: 'Prescriptions', Icon: Pill, show: ws.business_type === 'pharmacy' && can(ws, 'sell', 'active') },
    { s: 'Main', id: 'documents', label: 'Documents', Icon: FileText, show: true },
    { s: 'Inventory & Procurement', id: 'inventory', label: ws.business_type === 'supplier' ? 'Wholesale catalog' : 'Inventory', Icon: Boxes, show: true },
    { s: 'Inventory & Procurement', id: 'stock-alerts', label: 'Stock Alerts', Icon: AlertTriangle, show: true },
    { s: 'Inventory & Procurement', id: 'transfers', label: 'Stock Transfers', Icon: ArrowRightLeft, show: ws.role !== 'delivery_rider' },
    { s: 'Inventory & Procurement', id: 'categories', label: 'Categories', Icon: Boxes, show: can(ws, 'manageStock', 'active') },
    { s: 'Inventory & Procurement', id: 'imports', label: 'Bulk Imports', Icon: ClipboardList, show: can(ws, 'manageStock', 'active') || can(ws, 'manageStaff', 'active') },
    { s: 'Inventory & Procurement', id: 'restock', label: 'Restock (Suppliers)', Icon: ShoppingCart, show: ws.business_type === 'pharmacy' && canOrderStock(ws) },
    { s: 'Inventory & Procurement', id: 'orders', label: ws.business_type === 'supplier' ? 'Wholesale orders' : 'Supplier orders', Icon: ClipboardList, show: canOrderStock(ws) },
    { s: 'Inventory & Procurement', id: 'purchase-orders', label: 'Purchase approvals', Icon: ClipboardList, show: true },
    { s: 'Inventory & Procurement', id: 'suppliers', label: 'Suppliers', Icon: Store, show: can(ws, 'manageStock', 'active') },
    { s: 'Operations', id: 'deliveries', label: 'Deliveries & Tracking', Icon: Truck, show: ws.business_type === 'pharmacy' },
    { s: 'Operations', id: 'branches', label: 'Branches', Icon: GitBranch, show: true },
    { s: 'Operations', id: 'staff', label: 'Staff & Roles', Icon: Users2, show: can(ws, 'manageBranches', 'active') },
    { s: 'Operations', id: 'shifts', label: 'Shifts', Icon: Clock, show: true },
    { s: 'Operations', id: 'expenses', label: 'Expenses', Icon: DollarSign, show: can(ws, 'viewFinance', ws.status) },
    { s: 'Insights & Reports', id: 'reports', label: 'Sales Reports', Icon: BarChart3, show: true },
    { s: 'Insights & Reports', id: 'ai-reports', label: 'AI Email Reports', Icon: ClipboardList, show: ws.role==='owner'||ws.role==='admin' },
    { s: 'System', id: 'billing', label: 'Billing & Subscription', Icon: DollarSign, show: ws.role === 'owner' },
    { s: 'System', id: 'settings', label: 'Settings', Icon: GitBranch, show: ws.role === 'owner' || ws.role === 'admin' },
  ].filter(permittedModule);
  const nav = ws.business_type === 'supplier' ? supplierNav : pharmacyNav;
  const sidebarNav = nav;
  // Custom profiles need not include the default dashboard. Reconcile the open
  // module after branch or access changes without granting any new permission.
  const accessibleTab = accessibleWorkspaceTab(tab, nav);
  useEffect(() => {
    if (scope.ready && accessibleTab && accessibleTab !== tab) setTabRaw(accessibleTab);
  }, [scope.ready, accessibleTab, tab]);

  const navigation = (collapsed = false) => (
      <aside className="flex w-full h-full min-h-0 bg-[#0F172A] text-slate-300 flex-col shrink-0">
        <div className={`border-b border-slate-800 flex items-center shrink-0 ${collapsed ? 'h-24 flex-col justify-center gap-2' : 'px-4 h-16 justify-between gap-2'}`}>
          <img src={collapsed ? BRAND.markUrl : BRAND.logoWhiteUrl} alt="Afyadawa" className={collapsed ? 'h-7 w-7 object-contain' : 'h-7 w-auto min-w-0 max-w-[145px]'} />
          <button type="button" className="hidden xl:inline-flex shrink-0 rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-blue-400" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setSidebarCollapsed(value => !value)}>{collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button>
        </div>
        <nav aria-label="Workspace navigation" className={`${collapsed ? 'p-2' : 'p-3'} space-y-1 flex-1 min-h-0 overflow-y-auto overscroll-contain`}>
          {sidebarNav.map((n, i) => (<div key={n.id}>
            {n.s !== sidebarNav[i - 1]?.s && <div className={collapsed ? 'sr-only' : 'px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500'}>{n.s}</div>}
            <button aria-label={n.label} aria-current={tab === n.id ? 'page' : undefined} title={collapsed ? n.label : undefined} onClick={() => setTab(n.id)} className={`w-full flex items-center gap-3 py-2.5 rounded-xl text-sm font-semibold ${collapsed ? 'justify-center px-2' : 'px-3'} ${tab === n.id ? 'bg-blue-600 text-white' : 'hover:bg-slate-800 hover:text-white'}`}>
              <n.Icon className="w-4 h-4 shrink-0" /> <span className={collapsed ? 'sr-only' : ''}>{n.label}</span>
            </button></div>))}
        </nav>
        <div className={`${collapsed ? 'p-2' : 'p-3'} border-t border-slate-800 shrink-0`}>
          <div className={collapsed ? 'sr-only' : 'px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500'}>Account</div>
          <Link to="/account" title={collapsed ? 'Account & password' : undefined} aria-label="Account & password" className={`w-full flex items-center gap-2 py-2 rounded-xl text-xs font-bold hover:bg-slate-800 ${collapsed ? 'justify-center px-2' : 'px-3'}`}><UserRound className="w-3.5 h-3.5 shrink-0" /><span className={collapsed ? 'sr-only' : ''}>Account &amp; password</span></Link>
          <button onClick={onSignOut} title={collapsed ? 'Sign out' : undefined} aria-label="Sign out" className={`w-full flex items-center gap-2 py-2 rounded-xl text-xs font-bold hover:bg-slate-800 ${collapsed ? 'justify-center px-2' : 'px-3'}`}><LogOut className="w-3.5 h-3.5 shrink-0" /><span className={collapsed ? 'sr-only' : ''}>Sign out</span></button>
        </div>
      </aside>
  );

  return (
    <div style={{ '--workspace-sidebar': sidebarCollapsed ? '72px' : '240px' } as React.CSSProperties} className="min-h-screen bg-[#F4F6FA] text-slate-900 flex font-sans antialiased">
      <div className={`hidden xl:flex fixed inset-y-0 left-0 z-40 h-[100dvh] ${sidebarCollapsed ? 'w-[72px]' : 'w-60'}`}>{navigation(sidebarCollapsed)}</div>

      <div className={`flex-1 min-w-0 flex flex-col overflow-x-hidden ${sidebarCollapsed ? 'xl:ml-[72px]' : 'xl:ml-60'}`}>
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 min-h-16 py-2 flex flex-wrap items-center justify-between gap-3">
          <MobileNavigation>{navigation()}</MobileNavigation>
          {userMode ? <div className="min-w-0 flex-1"><ShiftHeaderWidget compact key={`${ws.id}:${userId}`} ws={ws} userId={userId} employeeName={profile?.full_name || 'User'} onOpen={() => setTab('shifts')} /></div> : <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0 flex-1">
            {all.length > 1 ? (
              <select aria-label="Pharmacy" className="font-black text-slate-900 bg-transparent text-sm w-full sm:w-auto max-w-[220px] min-w-0" value={ws.id} onChange={(e) => onSwitch(e.target.value)}>
                {all.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            ) : <span className="font-black text-slate-900 text-sm truncate">{ws.name}</span>}
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 self-start truncate max-w-full">{ws.plan_name} · {STATUS_LABELS[ws.status]}</span>
            <InventoryBranchSelect branches={scope.branches} value={scope.branch} onChange={scope.setBranch} allowAll={scope.allowAll} className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs max-w-44" />
          </div>}
          <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">{!userMode && <><TrialCountdownBadge ws={ws} userId={userId} onCompletePayment={()=>setCheckoutOpen(true)}/><BusinessOperatingStatus ws={ws} userId={userId}/><ShiftHeaderWidget key={`${ws.id}:${userId}`} ws={ws} userId={userId} employeeName={profile?.full_name || 'Your shift'} onOpen={() => setTab('shifts')} /></>}<NotificationBell extra={extra} />{canPreview && !userMode ? (
            <select aria-label="Switch role view" title="See the workspace as each role sees it" value={viewAs ?? ''} onChange={(e) => { setViewAs((e.target.value || null) as WorkspaceRole | null); setTabRaw('overview'); }} className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 max-w-[170px]">
              <option value="">{roleLabel(realWs.role)} (full view)</option>
              {STAFF_ROLES.map((r) => <option key={r.value} value={r.value}>View as {r.label}</option>)}
            </select>
          ) : null}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <label title={ws.role === 'owner' ? 'Upload business logo' : profile?.full_name || 'User profile'} className={`w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white font-black text-sm overflow-hidden shrink-0 ${ws.role === 'owner' ? 'cursor-pointer' : ''}`}>
                {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" /> : !userMode && logo ? <img src={logo} alt={`${ws.name} logo`} className="w-full h-full object-cover" /> : (profile?.full_name || 'U').charAt(0).toUpperCase()}
                {ws.role === 'owner' && <input type="file" accept="image/*" className="hidden" onChange={(e) => void uploadLogo(e.target.files?.[0])} />}
              </label>
              {!userMode && <div className="hidden sm:block leading-tight min-w-0"><div className="text-xs font-black text-slate-900 truncate max-w-[140px]">{profile?.full_name || 'User'}</div><div className="text-[11px] font-bold text-blue-600">{realWs.access?.profile_name || roleLabel(realWs.role)}</div></div>}
            </div></div>
        </header>
        {!(tab === 'overview' && realWs.status === 'trial') && <SubscriptionBanner business={realWs} role={ws.role} permissions={ws.access?.permissions} />}


        <main className="p-3 sm:p-4 space-y-4 max-w-[1500px] w-full mx-auto">
          {viewAs && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-bold text-amber-900">
              <span>Previewing what a {roleLabel(viewAs)} sees. Actions still use your own permissions.</span>
              <button onClick={() => { setViewAs(null); setTabRaw('overview'); }} className="px-3 py-1 rounded-lg bg-amber-600 text-white">Back to full view</button>
            </div>)}
          <ShiftReminders ws={{...realWs,active_branch_id:scope.branch||null}} userId={userId} disabled={readOnly} />
          {readOnly && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-rose-900">
              <div className="flex items-center gap-2 font-bold"><AlertTriangle className="w-4 h-4" />
                {ws.status === 'pending' ? 'Waiting for admin approval — you can look around but not make changes yet.' : `This account is ${STATUS_LABELS[ws.status].toLowerCase()}. Everything is read-only until the yearly payment is confirmed.`}
              </div>
              {canManageSubscription(ws.role,ws.access?.permissions) && <Link to="/account" hash={ws.role==='manager'?`subscription-${ws.id}`:'subscription'} className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap">{ws.status === 'pending' ? 'View status' : 'Pay yearly'}</Link>}
            </div>)}
          {checkoutOpen&&<WorkspaceSubscriptionCheckout ws={ws} userId={userId} onClose={()=>setCheckoutOpen(false)}/>}
          <WorkspaceAccessFrame expired={ws.status==='expired'&&readOnly&&tab!=='billing'}>
          {!scope.ready ? <p className="text-sm text-slate-500">Checking branch access…</p> : !nav.some(item=>item.id===tab) ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Access denied. Your current workspace access does not include this module.</div> : <WorkspaceModuleBoundary key={`${ws.id}:${tab}:${ws.access?.revision??''}`}><Suspense key={tab} fallback={<ModuleSkeleton/>}>
          {tab === 'expenses' && (
            <div className="flex justify-end gap-2">{can(ws, 'viewFinance', 'active') && <ReportButton ws={ws} range={range} />}<DateRangeFilter value={range} onChange={setRange} /></div>)}
          {tab === 'overview' && (['owner','admin','manager','inventory_manager'].includes(ws.role) || ws.business_type==='supplier' && ws.role!=='delivery_rider' ? <BusinessDashboard key={`${ws.id}:${ws.role}:${ws.access?.revision??''}`} ws={ws} userId={userId} onNavigate={setTab} allowedTabs={nav.map(n=>n.id)} onCreatePurchase={lines=>{setPurchaseSeed(lines);setTab('purchase-orders');}} /> : <DailyWorkspaceDashboard key={`${ws.id}:${ws.role}:${ws.access?.revision??''}`} ws={ws} userId={userId} onNavigate={setTab} allowedTabs={nav.map(n=>n.id)} />)}
          {tab === 'purchase-orders' && <ProcurementTab key={`${ws.id}:${ws.role}:${ws.access?.revision??''}`} ws={ws} userId={userId} seed={purchaseSeed} onBack={()=>{setPurchaseSeed(null);setTab('overview');}} onOrders={()=>{setOrdersSide('buyer');setTab('orders');}} />}
          {tab === 'availability' && <InventoryAvailability ws={ws} />}
          {tab === 'payments' && <SupplierPayments ws={ws} />}
          {tab === 'reports' && (ws.business_type === 'supplier' ? <SupplierReports ws={ws}/> : <SalesReportsTab ws={ws} range={range} onRangeChange={setRange} isMounted={isMounted} actions={can(ws, 'viewFinance', 'active') ? <ReportButton ws={ws} range={range} /> : undefined}/>)}
          {tab === 'notifications' && <SupplierNotifications ws={ws} />}
          {tab === 'messages' && <SupplierMessages ws={ws} />}
          {tab === 'invoices' && <DocumentsTab ws={ws} />}
          {tab === 'sales-reports' && <BusinessSalesTab ws={ws} range={range} onRangeChange={setRange}/>}
          {tab === 'ai-reports' && <PlanFeatureGate ws={ws} feature="ai"><AIReportsTab ws={ws} /></PlanFeatureGate>}
          {tab === 'imports' && <ImportsTab ws={ws} />}
          {(['suppliers','categories'] as const).map(module => tab === module && <RecordsTab key={module} ws={ws} module={module} />)}
          {tab === 'settings' && <BusinessSettings ws={ws} all={all} onSwitch={onSwitch} onNavigate={setTab} allowedTabs={nav.map(n=>n.id)}/>}
          {tab === 'inventory' && <InventoryTab ws={ws} userId={userId} onImport={can(ws, 'manageStock', 'active') ? () => setTab('imports') : undefined} />}
          {tab === 'stock-alerts' && <StockAlertsTab key={alertView} ws={ws} initialView={alertView} onOrder={ws.business_type === 'pharmacy' && canOrderStock(ws) ? (p?: RestockPrefill) => { setPrefill(p ?? null); setTab('restock'); } : undefined} />}
          {tab === 'pos' && <PosTab ws={ws} onNavigate={setTab} onPrescription={nav.some(n=>n.id==='rx')?items=>{setRxSeed(items);setTab('rx');}:undefined} />}
          {tab === 'billing' && ws.role==='owner' && <BusinessBilling pharmacyId={ws.id} userId={userId} />}
          {tab === 'demand' && <PlanFeatureGate ws={ws} feature="forecasting"><MarketDemandTab ws={ws} /></PlanFeatureGate>}
          {tab === 'covlo' && <PlanFeatureGate ws={ws} feature="covlo"><CovloTab ws={ws} userId={userId} /></PlanFeatureGate>}
          {tab === 'rx-capture' && <PrescriptionCaptureLedger ws={ws} />}
          {tab === 'rx' && <DispenserTab ws={ws} userId={userId} initialItems={rxSeed} onClearInitial={()=>setRxSeed(null)} />}
          {tab === 'restock' && <MarketplaceTab key={prefill?.name ?? 'all'} ws={ws} userId={userId} prefill={prefill} onClearPrefill={() => setPrefill(null)} onOrdered={() => { setPrefill(null); setTab('orders'); }} />}
          {tab === 'orders' && <OrdersTab key={ordersSide??'default'} ws={ws} {...(ordersSide ? {initialSide:ordersSide} : {})} />}
          {tab === 'deliveries' && <DeliveriesTab ws={ws} />}
          {tab === 'branches' && <BranchesTab ws={ws} />}
          {tab === 'staff' && <StaffTab ws={ws} />}
          {tab === 'documents' && <DocumentsTab ws={ws} />}
          {tab === 'shifts' && <ShiftsTab ws={ws} userId={userId} />}
          {tab === 'transfers' && <TransfersTab ws={ws} userId={userId} />}
          {tab === 'expenses' && <ExpensesTab ws={ws} userId={userId} range={range} />}
          </Suspense></WorkspaceModuleBoundary>}
          </WorkspaceAccessFrame>
        </main>
      </div>
      {tab !== 'covlo' && !readOnly && hasCovloAccess(ws) && <CovloBubble key={`${userId}:${ws.id}:${scope.branch}:${ws.access?.revision || ''}`} ws={ws} onOpenWorkspace={()=>setTab('covlo')} />}
    </div>
  );
}
