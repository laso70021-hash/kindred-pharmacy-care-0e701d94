import { BusinessChatPresence } from "./BusinessChatPresence";
import { ResolutionCenter } from "./ResolutionCenter";
import { ReceivedOrdersLedger } from './ReceivedOrdersLedger';
import { DailyWorkspaceDashboard } from './DailyWorkspaceDashboard';
import { BusinessBilling } from '@/components/account/BusinessBilling';
import { BusinessSettings } from './BusinessSettings';
import { canManageSubscription } from '@/lib/dashboard-roles';
import { AccessService } from '@/lib/access-service';
import { SubscriptionBanner } from '@/components/account/SubscriptionBanner';
import { MobileNavigation } from '@/components/common/MobileNavigation';
import { PlanFeatureGate } from './PlanFeatureGate';
import { RecordsTab } from './RecordsTab';
import { AIReportsTab } from './AIReportsTab';
import { SalesReportsTab } from './SalesReportsTab';
import { SalesTab } from './SalesTab';
import { WorkspaceHeaderActionsContext } from './workspace-header-context';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { ImportsTab } from './ImportsTab';
import { SmartDocTab } from './SmartDocTab';
import { BRAND } from '@/lib/brand';
import { useAuth } from '@/hooks/useAuth';
import { useEffect, useState, useSyncExternalStore } from 'react';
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
import { BranchesTab } from './BranchesTab';
import { StaffTab } from './StaffTab';
import { InventoryTab } from './InventoryTab';
import { ExpensesTab } from './ExpensesTab';
import { MarketplaceTab } from './MarketplaceTab';
import { OrdersTab } from './OrdersTab';
import { PosTab } from './PosTab';
import { PosMode } from './PosMode';
import { DispenserTab } from './DispenserTab';
import { ShiftsTab } from './ShiftsTab';
import { ShiftReminders, ShiftHeaderWidget } from './ShiftControl';
import { DocumentsTab } from './DocumentsTab';
import { StockAlertsTab } from './StockAlertsTab';
import { RoleHome } from './RoleHome';
import { CovloTab } from './CovloTab';
import { CovloBubble } from './CovloBubble';
import { MarketDemandTab } from './MarketDemandTab';
import { DeliveriesTab } from './DeliveriesTab';
import { TransfersTab } from './TransfersTab';
import { ArrowRightLeft } from 'lucide-react';
import { Truck } from 'lucide-react';
import { TrendingUp } from 'lucide-react';
import { Bot } from 'lucide-react';
import { SupplierDashboard, InventoryAvailability, SupplierPayments, SupplierReports, SupplierNotifications, SupplierMessages } from './SupplierPortal';
import { Bell, MessageCircle, Wallet, Layers, Settings as SettingsIcon } from 'lucide-react';
import { homeFor } from '@/lib/role-home';
import type { RestockPrefill } from '@/lib/supplier-match';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import { InventoryBranchSelect } from './InventoryBranchSelect';
import { hasPermission, hasCovloAccess } from '@/lib/access';
import { useSidebarGroups } from '@/hooks/useSidebarGroups';
import { WorkspaceSidebarGroup } from './WorkspaceSidebarGroup';

const sub = () => () => {};
const canonicalWorkspaceModule = (business: Workspace['business_type'], module: string) => business === 'supplier'
  ? ({invoices:'documents',reports:'sales-reports'} as Record<string,string>)[module] ?? module
  : module;

export function PharmacyWorkspace({ ws: realWs, all, userId, onSwitch, onSignOut }: { ws: Workspace; all: Workspace[]; userId: string; onSwitch: (id: string) => void; onSignOut: () => void }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [headerActions, setHeaderActions] = useState<HTMLDivElement | null>(null);
  const [viewAs, setViewAs] = useState<WorkspaceRole | null>(null);
  const scope=useInventoryScope(realWs,false,false);
  const {data: previewProfiles=[]}=useQuery({queryKey:['access-profiles',realWs.id],queryFn:()=>AccessService.profiles(realWs.id),enabled:realWs.role==='admin'});
  const previewProfile=previewProfiles.find(p=>p.is_default&&p.legacy_role===viewAs);
  const ws: Workspace = { ...realWs, ...(viewAs?{role:viewAs,access:{permissions:previewProfile?.permissions??[],branch_permissions:{},organization_access:false,profile_name:previewProfile?.name??roleLabel(viewAs),revision:`preview-${viewAs}-${realWs.access?.revision??''}`}}:{}), active_branch_id:scope.branch||null };
  const canPreview = realWs.role === 'admin';
  const userMode = ws.role !== 'owner' && ws.role !== 'admin';
  const isMounted = useSyncExternalStore(sub, () => true, () => false);
  const [tab, setTabRaw] = useState('overview');
  useEffect(() => {
    const open = () => {
      const hash = window.location.hash.slice(1);
      const requested = hash.split('/')[0] ?? '';
      const module = canonicalWorkspaceModule(realWs.business_type,requested);
      if(module !== requested) window.history.replaceState(window.history.state,'',`#${[module,...hash.split('/').slice(1)].join('/')}`);
      if (/^[a-z][a-z-]*$/.test(module)) setTabRaw(module);
      else if (!hash) setTabRaw('overview');
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, [realWs.business_type]);
  const [alertView, setAlertView] = useState<'restock' | 'expiry'>('restock');
  const setTab = (t: string) => { const module = canonicalWorkspaceModule(realWs.business_type,t.startsWith('stock-alerts') ? 'stock-alerts' : t); if (module === 'stock-alerts') setAlertView(t.endsWith(':expiry') ? 'expiry' : 'restock'); setTabRaw(module); if (typeof window !== 'undefined') window.location.hash = module; };
  const [prefill, setPrefill] = useState<RestockPrefill | null>(null);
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
  const modulePermissions:Record<string,string>={overview:'dashboard.view',covlo:'ai.use',demand:'reports.view',orders:'procurement.view',inventory:'inventory.view',imports:'products.import','smart-doc':'products.import',availability:'inventory.view','rx-capture':'procurement.view',invoices:'documents.view',payments:'reports.finance',notifications:'dashboard.view',reports:'reports.view','ai-reports':'settings.manage',messages:'procurement.view',staff:'staff.view',transfers:'inventory.transfer',branches:'branches.view',shifts:'shifts.view',settings:'settings.manage',pos:'sales.pos',rx:'prescriptions.view',documents:'documents.view','stock-alerts':'inventory.alerts',categories:'products.edit',restock:'procurement.manage',suppliers:'suppliers.view',deliveries:'deliveries.view',expenses:'reports.finance','sales-reports':'reports.view'};
  const permittedModule=(item:{id:string;show:boolean})=>{
    if(item.id==='sales')return ['sales.history','prices.selling','reports.analytics'].every(permission=>hasPermission(ws,permission,ws.active_branch_id??null));
    if(item.id==='smart-doc')return hasPermission(ws,'documents.view',ws.active_branch_id??null);
    if(item.id==='messages')return hasPermission(ws,'procurement.view',null);
    if(item.id==='resolution-center')return hasPermission(ws,'procurement.view',ws.business_type==='supplier'?null:ws.active_branch_id??null)||hasPermission(ws,'inventory.view',ws.active_branch_id??null);
    if(item.id==='rx-capture')return hasPermission(ws,'procurement.view',null);
    if(item.id==='billing')return ws.role==='owner';
    if(ws.business_type==='pharmacy' && !['owner','admin','manager'].includes(ws.role) && ['reports','sales-reports','payments','expenses','ai-reports'].includes(item.id))return false;
    if(item.id==='covlo')return hasCovloAccess(ws);
    if(!ws.access)return item.show;
    const organization=['settings','expenses','ai-reports'].includes(item.id)||ws.business_type==='supplier'&&['orders','payments','reports','messages','invoices','demand'].includes(item.id);
    return hasPermission(ws,modulePermissions[item.id]??'dashboard.view',organization?null:ws.active_branch_id??null);
  };

  const supplierNav = [
    { s: 'Main', id: 'overview', label: 'Dashboard', Icon: LayoutDashboard, show: true },
    { s: 'Main', id: 'covlo', label: 'Covlo AI', Icon: Bot, show: true },
    { s: 'Sales & Finance', id: 'pos', label: 'Cashier (POS)', Icon: Store, show: can(ws,'sell','active') },
    { s: 'Sales & Finance', id: 'sales', label: 'Sales', Icon: BarChart3, show: true },
    { s: 'Sales & Finance', id: 'payments', label: 'Payments', Icon: Wallet, show: can(ws, 'viewFinance', ws.status) },
    { s: 'Sales & Finance', id: 'expenses', label: 'Expenses', Icon: Wallet, show: can(ws,'viewFinance',ws.status) },
    { s: 'Inventory & Orders', id: 'inventory', label: 'Product Catalogue', Icon: Boxes, show: true },
    { s: 'Inventory & Orders', id: 'availability', label: 'Inventory Availability', Icon: Layers, show: true },
    { s: 'Inventory & Orders', id: 'stock-alerts', label: 'Stock Alerts', Icon: AlertTriangle, show: true },
    { s: 'Inventory & Orders', id: 'categories', label: 'Categories', Icon: Boxes, show: can(ws,'manageStock','active') },
    { s: 'Inventory & Orders', id: 'suppliers', label: 'Suppliers', Icon: Store, show: can(ws,'manageStock','active') },
    { s: 'Inventory & Orders', id: 'orders', label: 'Purchase Orders', Icon: ShoppingCart, show: true },
    { s: 'Inventory & Orders', id: 'transfers', label: 'Stock Transfers', Icon: ArrowRightLeft, show: ws.role !== 'delivery_rider' },
    { s: 'Documents', id: 'smart-doc', label: 'Smart Doc', Icon: FileText, show: can(ws, 'manageStock', 'active') },
    { s: 'Documents', id: 'documents', label: 'Documents', Icon: FileText, show: true },
    {s: 'Inventory & Orders',id:'rx-capture',label:'Received orders',Icon:ClipboardList,show:true},
    { s: 'Insights & Reports', id: 'sales-reports', label: 'Reports', Icon: BarChart3, show: true },
    { s: 'Insights & Reports', id: 'demand', label: 'Market Demand', Icon: TrendingUp, show: true },
    { s: 'Insights & Reports', id: 'ai-reports', label: 'AI Email Reports', Icon: ClipboardList, show: ws.role === 'owner' || ws.role === 'admin' },
    { s: 'Operations', id: 'deliveries', label: 'Deliveries & Tracking', Icon: Truck, show: true },
    { s: 'Operations',id:'resolution-center',label:'Resolution Center',Icon:ClipboardList,show:true },
    { s: 'Operations', id: 'messages', label: 'Messages', Icon: MessageCircle, show: true },
    { s: 'Operations', id: 'notifications', label: 'Notifications', Icon: Bell, show: true },
    { s: 'Operations', id: 'branches', label: 'Warehouses', Icon: GitBranch, show: true },
    { s: 'Operations', id: 'staff', label: 'Staff & Roles', Icon: Users2, show: can(ws, 'manageBranches', 'active') },
    { s: 'Operations', id: 'shifts', label: 'Shifts', Icon: Clock, show: true },
    { s: 'System', id: 'billing', label: 'Billing & Subscription', Icon: DollarSign, show: ws.role === 'owner' },
    { s: 'System', id: 'settings', label: 'Settings', Icon: SettingsIcon, show: ws.role === 'owner' || ws.role === 'admin' },
  ].filter(permittedModule);

  const pharmacyNav = [
    { s: 'Main', id: 'overview', label: homeFor(ws.role) === 'business' ? 'Overview' : 'My Dashboard', Icon: LayoutDashboard, show: true },
    { s: 'Main', id: 'covlo', label: 'Covlo AI', Icon: Bot, show: true },
    { s: 'Main', id: 'pos', label: 'Cashier (POS)', Icon: Store, show: ws.business_type === 'pharmacy' && can(ws, 'sell', 'active') },
    { s: 'Main', id: 'sales', label: 'Sales', Icon: BarChart3, show: true },
    { s: 'Main', id: 'rx', label: 'Prescriptions', Icon: Pill, show: ws.business_type === 'pharmacy' && can(ws, 'sell', 'active') },
    { s: 'Main', id: 'documents', label: 'Documents', Icon: FileText, show: true },
    { s: 'Inventory & Procurement', id: 'inventory', label: ws.business_type === 'supplier' ? 'Wholesale catalog' : 'Inventory', Icon: Boxes, show: true },
    { s: 'Inventory & Procurement', id: 'stock-alerts', label: 'Stock Alerts', Icon: AlertTriangle, show: true },
    { s: 'Inventory & Procurement', id: 'transfers', label: 'Stock Transfers', Icon: ArrowRightLeft, show: ws.role !== 'delivery_rider' },
    { s: 'Inventory & Procurement', id: 'categories', label: 'Categories', Icon: Boxes, show: can(ws, 'manageStock', 'active') },
    { s: 'Inventory & Procurement', id: 'smart-doc', label: 'Smart Doc', Icon: FileText, show: can(ws, 'manageStock', 'active') },
    { s: 'Inventory & Procurement', id: 'restock', label: 'Restock (Suppliers)', Icon: ShoppingCart, show: ws.business_type === 'pharmacy' && canOrderStock(ws) },
    { s: 'Inventory & Procurement', id: 'orders', label: ws.business_type === 'supplier' ? 'Wholesale orders' : 'Supplier orders', Icon: ClipboardList, show: canOrderStock(ws) },
    { s: 'Inventory & Procurement', id: 'suppliers', label: 'Suppliers', Icon: Store, show: can(ws, 'manageStock', 'active') },
    { s: 'Operations',id:'resolution-center',label:'Resolution Center',Icon:ClipboardList,show:true },
    { s: 'Operations',id:'messages',label:'Messages',Icon:MessageCircle,show:true },
    { s: 'Operations', id: 'deliveries', label: 'Deliveries & Tracking', Icon: Truck, show: ws.business_type === 'pharmacy' },
    { s: 'Operations', id: 'branches', label: 'Branches', Icon: GitBranch, show: true },
    { s: 'Operations', id: 'staff', label: 'Staff & Roles', Icon: Users2, show: can(ws, 'manageBranches', 'active') },
    { s: 'Operations', id: 'shifts', label: 'Shifts', Icon: Clock, show: true },
    { s: 'Operations', id: 'expenses', label: 'Expenses', Icon: DollarSign, show: can(ws, 'viewFinance', ws.status) },
    { s: 'Insights & Reports', id: 'sales-reports', label: 'Sales Reports', Icon: BarChart3, show: true },
    { s: 'Insights & Reports', id: 'ai-reports', label: 'AI Email Reports', Icon: ClipboardList, show: ws.role==='owner'||ws.role==='admin' },
    { s: 'System', id: 'billing', label: 'Billing & Subscription', Icon: DollarSign, show: ws.role === 'owner' },
    { s: 'System', id: 'settings', label: 'Settings', Icon: GitBranch, show: ws.role === 'owner' || ws.role === 'admin' },
  ].filter(permittedModule);
  const nav = ws.business_type === 'supplier' ? supplierNav : pharmacyNav;
  const sidebarNav = nav;
  const sidebarGroups = Array.from(new Set(sidebarNav.map(item=>item.s))).map(label=>({label,items:sidebarNav.filter(item=>item.s===label)}));
  const activeGroup = sidebarNav.find(item=>item.id===tab)?.s;
  const groupPreferences = useSidebarGroups(userId,ws.id,tab,activeGroup);

  const navigation = (collapsed = false) => (
      <aside className="flex w-full h-full min-h-0 bg-[#0F172A] text-slate-300 flex-col shrink-0">
        <div className={`border-b border-slate-800 flex items-center shrink-0 ${collapsed ? 'h-24 flex-col justify-center gap-2' : 'px-4 h-16 justify-between gap-2'}`}>
          <img src={collapsed ? BRAND.markUrl : BRAND.logoWhiteUrl} alt="Afyadawa" className={collapsed ? 'h-7 w-7 object-contain' : 'h-7 w-auto min-w-0 max-w-[145px]'} />
          <button type="button" className="hidden xl:inline-flex shrink-0 rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-blue-400" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setSidebarCollapsed(value => !value)}>{collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button>
        </div>
        <nav aria-label="Workspace navigation" className={`${collapsed ? 'p-2' : 'p-3'} space-y-1 flex-1 min-h-0 overflow-y-auto overscroll-contain`}>
          {sidebarGroups.map(group=><WorkspaceSidebarGroup key={group.label} label={group.label} open={groupPreferences.isExpanded(group.label)} onOpenChange={open=>groupPreferences.setExpanded(group.label,open)} compact={collapsed}>
            {group.items.map(n=><div key={n.id}>
            <button aria-label={n.label} aria-current={tab === n.id ? 'page' : undefined} title={collapsed ? n.label : undefined} onClick={() => setTab(n.id)} className={`w-full flex items-center gap-3 py-2.5 rounded-xl text-sm font-semibold ${collapsed ? 'justify-center px-2' : 'px-3'} ${tab === n.id ? 'bg-blue-600 text-white' : 'hover:bg-slate-800 hover:text-white'}`}>
              <n.Icon className="w-4 h-4 shrink-0" /> <span className={collapsed ? 'sr-only' : ''}>{n.label}</span>
            </button></div>)}
          </WorkspaceSidebarGroup>)}
        </nav>
        <div className={`${collapsed ? 'p-2' : 'p-3'} border-t border-slate-800 shrink-0`}>
          <WorkspaceSidebarGroup label="Account" open={groupPreferences.isExpanded('Account')} onOpenChange={open=>groupPreferences.setExpanded('Account',open)} compact={collapsed}>
          <Link to="/account" title={collapsed ? 'Account & password' : undefined} aria-label="Account & password" className={`w-full flex items-center gap-2 py-2 rounded-xl text-xs font-bold hover:bg-slate-800 ${collapsed ? 'justify-center px-2' : 'px-3'}`}><UserRound className="w-3.5 h-3.5 shrink-0" /><span className={collapsed ? 'sr-only' : ''}>Account &amp; password</span></Link>
          <button onClick={onSignOut} title={collapsed ? 'Sign out' : undefined} aria-label="Sign out" className={`w-full flex items-center gap-2 py-2 rounded-xl text-xs font-bold hover:bg-slate-800 ${collapsed ? 'justify-center px-2' : 'px-3'}`}><LogOut className="w-3.5 h-3.5 shrink-0" /><span className={collapsed ? 'sr-only' : ''}>Sign out</span></button>
          </WorkspaceSidebarGroup>
        </div>
      </aside>
  );

  if (isMounted && scope.ready && tab === 'pos' && nav.some(item => item.id === 'pos')) {
    return <PosMode><BusinessChatPresence ws={realWs}/><PosTab ws={ws} onExit={() => setTab('overview')} /></PosMode>;
  }

  return (
    <WorkspaceHeaderActionsContext.Provider value={headerActions}>
    <div style={{ '--workspace-sidebar': sidebarCollapsed ? '72px' : '240px' } as React.CSSProperties} className="min-h-screen bg-[#F4F6FA] text-slate-900 flex font-sans antialiased">
      <div className={`hidden xl:flex fixed inset-y-0 left-0 z-40 h-[100dvh] ${sidebarCollapsed ? 'w-[72px]' : 'w-60'}`}>{navigation(sidebarCollapsed)}</div>

      <div className={`flex-1 min-w-0 flex flex-col overflow-x-hidden ${sidebarCollapsed ? 'xl:ml-[72px]' : 'xl:ml-60'}`}>
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 min-h-16 py-2 flex flex-wrap items-center gap-3">
          <MobileNavigation>{navigation()}</MobileNavigation>
          <nav aria-label="Workspace breadcrumb" className="flex min-w-0 flex-1 items-center gap-2 text-sm text-slate-600">
            <a href={`/pharmacy?id=${encodeURIComponent(ws.id)}#overview`} className="hover:text-blue-600 hover:underline">Overview</a>
            {tab !== 'overview' && <><span aria-hidden="true">/</span><a href={`/pharmacy?id=${encodeURIComponent(ws.id)}#${encodeURIComponent(tab)}`} aria-current={tab === 'sales' ? undefined : 'page'} className="truncate hover:text-blue-600 hover:underline">{nav.find(item => item.id === tab)?.label ?? 'Workspace'}</a></>}
            {tab === 'sales' && <><span aria-hidden="true">/</span><span aria-current="page" className="truncate">Sales by Product</span></>}
          </nav>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2 max-w-full">
            <div ref={setHeaderActions} className="flex items-center gap-2" />
            <ShiftHeaderWidget compact key={`${ws.id}:${userId}`} ws={ws} userId={userId} employeeName="My shift" onOpen={() => setTab('shifts')} />
            <NotificationBell extra={extra} />
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" aria-label="Open profile menu" className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-50 focus-visible:outline-blue-600">
                  <span className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white font-black text-sm overflow-hidden shrink-0">
                    {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" /> : !userMode && logo ? <img src={logo} alt="" className="w-full h-full object-cover" /> : (profile?.full_name || 'U').charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden sm:block text-left leading-tight"><span className="block text-xs font-bold truncate max-w-32">{profile?.full_name || 'User'}</span><span className="block text-[11px] text-blue-600">{realWs.access?.profile_name || roleLabel(realWs.role)}</span></span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" aria-label="Profile settings" className="w-80 max-w-[calc(100vw-24px)] max-h-[75dvh] overflow-y-auto space-y-4 text-sm">
                <div><p className="font-bold">{profile?.full_name || 'User'}</p><p className="text-xs text-slate-500">{realWs.access?.profile_name || roleLabel(realWs.role)}</p></div>
                {canPreview && <label className="block space-y-1"><span className="text-xs font-semibold">Switch role view</span><select aria-label="Switch role view" value={viewAs ?? ''} onChange={e => { setViewAs((e.target.value || null) as WorkspaceRole | null); setTab('overview'); }} className="w-full rounded-lg border border-slate-200 bg-white p-2">
                  <option value="">{roleLabel(realWs.role)} (full view)</option>
                  {STAFF_ROLES.map(r => <option key={r.value} value={r.value}>View as {r.label}</option>)}
                </select></label>}
                <div className="space-y-2 border-t pt-3">
                  {all.length > 1 ? <label className="block space-y-1"><span className="text-xs font-semibold">Business</span><select aria-label="Pharmacy" value={ws.id} onChange={e => onSwitch(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white p-2">{all.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label> : <p className="font-semibold">{ws.name}</p>}
                  {scope.branches.length > 1 && <label className="block space-y-1"><span className="text-xs font-semibold">Branch</span><InventoryBranchSelect branches={scope.branches} value={scope.branch} onChange={scope.setBranch} allowAll={scope.allowAll} className="w-full rounded-lg border border-slate-200 bg-white p-2" /></label>}
                  {realWs.role === 'owner' && <label className="block text-xs font-semibold">Business logo<input aria-label="Upload business logo" type="file" accept="image/*" className="mt-1 block w-full text-xs" onChange={e => void uploadLogo(e.target.files?.[0])} /></label>}
                </div>
                <div className="border-t pt-3 space-y-2"><Link to="/account" className="block text-blue-600 hover:underline">Account &amp; password</Link><button type="button" onClick={onSignOut} className="text-slate-700 hover:text-blue-600">Sign out</button></div>
              </PopoverContent>
            </Popover>
          </div>
        </header>
        {!(tab === 'overview' && realWs.status === 'trial') && <SubscriptionBanner business={realWs} role={ws.role} permissions={ws.access?.permissions} />}


        <main className="p-3 sm:p-4 space-y-4 max-w-[1500px] w-full mx-auto">
          {viewAs && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-bold text-amber-900">
              <span>Previewing what a {roleLabel(viewAs)} sees. Actions still use your own permissions. Change role view in your profile menu.</span>
            </div>)}
          <BusinessChatPresence ws={realWs}/>
          <ShiftReminders ws={{...realWs,active_branch_id:scope.branch||null}} userId={userId} disabled={readOnly} />
          {readOnly && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-rose-900">
              <div className="flex items-center gap-2 font-bold"><AlertTriangle className="w-4 h-4" />
                {ws.status === 'pending' ? 'Waiting for admin approval — you can look around but not make changes yet.' : `This account is ${STATUS_LABELS[ws.status].toLowerCase()}. Everything is read-only until the yearly payment is confirmed.`}
              </div>
              {canManageSubscription(ws.role,ws.access?.permissions) && <Link to="/account" hash={ws.role==='manager'?`subscription-${ws.id}`:'subscription'} className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap">{ws.status === 'pending' ? 'View status' : 'Pay yearly'}</Link>}
            </div>)}
          {!scope.ready ? <p className="text-sm text-slate-500">Checking branch access…</p> : !nav.some(item=>item.id===tab) ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Access denied. Your current workspace access does not include this module.</div> : <>
          {tab === 'expenses' && (
            <div className="flex justify-end gap-2">{can(ws, 'viewFinance', 'active') && <ReportButton ws={ws} range={range} />}<DateRangeFilter value={range} onChange={setRange} /></div>)}
          {tab === 'overview' && <DailyWorkspaceDashboard key={`${ws.id}:${ws.role}:${ws.access?.revision??''}`} ws={ws} userId={userId} onNavigate={setTab} allowedTabs={nav.map(n=>n.id)} />}
          {tab === 'availability' && <InventoryAvailability ws={ws} />}
          {tab === 'payments' && <SupplierPayments ws={ws} />}
          {tab === 'notifications' && <SupplierNotifications ws={ws} />}
          {tab === 'resolution-center' && <ResolutionCenter key={`${userId}:${ws.id}:${ws.access?.revision??''}`} ws={ws}/>}
          {tab === 'messages' && <SupplierMessages ws={ws} />}
          {tab === 'sales-reports' && <><SalesReportsTab ws={ws} range={range} onRangeChange={setRange} isMounted={isMounted} actions={can(ws, 'viewFinance', 'active') ? <ReportButton ws={ws} range={range} /> : undefined} />{ws.business_type === 'supplier' && <details className="rounded-xl border bg-white p-4"><summary className="font-semibold cursor-pointer">Wholesale order reports</summary><SupplierReports ws={ws}/></details>}</>}
          {tab === 'ai-reports' && <PlanFeatureGate ws={ws} feature="ai"><AIReportsTab ws={ws} /></PlanFeatureGate>}
          {tab === 'imports' && <ImportsTab ws={ws} />}
          {tab === 'smart-doc' && <PlanFeatureGate ws={ws} feature="import_ai"><SmartDocTab key={ws.id} ws={ws} /></PlanFeatureGate>}
          {(['suppliers','categories'] as const).map(module => tab === module && <RecordsTab key={module} ws={ws} module={module} />)}
          {tab === 'settings' && <BusinessSettings ws={ws} all={all} onSwitch={onSwitch} onNavigate={setTab} allowedTabs={nav.map(n=>n.id)}/>}
          {tab === 'inventory' && <InventoryTab ws={ws} userId={userId} onImport={can(ws, 'manageStock', 'active') ? () => setTab('imports') : undefined} />}
          {tab === 'stock-alerts' && <StockAlertsTab key={alertView} ws={ws} initialView={alertView} onOrder={ws.business_type === 'pharmacy' && canOrderStock(ws) ? (p?: RestockPrefill) => { setPrefill(p ?? null); setTab('restock'); } : undefined} />}
          {tab === 'sales' && <SalesTab key={`${userId}:${ws.id}:${ws.access?.revision??''}`} ws={ws} />}
          {tab === 'billing' && ws.role==='owner' && <BusinessBilling pharmacyId={ws.id} userId={userId} />}
          {tab === 'demand' && <PlanFeatureGate ws={ws} feature="forecasting"><MarketDemandTab ws={ws} /></PlanFeatureGate>}
          {tab === 'covlo' && <PlanFeatureGate ws={ws} feature="covlo"><CovloTab ws={ws} userId={userId} /></PlanFeatureGate>}
          {tab === 'rx-capture' && <ReceivedOrdersLedger key={`${userId}:${ws.id}:${ws.access?.revision??''}`} ws={ws} />}
          {tab === 'rx' && <DispenserTab ws={ws} userId={userId} />}
          {tab === 'restock' && <MarketplaceTab key={prefill?.name ?? 'all'} ws={ws} userId={userId} prefill={prefill} onClearPrefill={() => setPrefill(null)} onOrdered={() => { setPrefill(null); setTab('orders'); }} />}
          {tab === 'orders' && <OrdersTab ws={ws} />}
          {tab === 'deliveries' && <DeliveriesTab ws={ws} />}
          {tab === 'branches' && <BranchesTab ws={ws} />}
          {tab === 'staff' && <StaffTab ws={ws} />}
          {tab === 'documents' && <DocumentsTab ws={ws} />}
          {tab === 'shifts' && <ShiftsTab ws={ws} userId={userId} />}
          {tab === 'transfers' && <TransfersTab ws={ws} userId={userId} />}
          {tab === 'expenses' && <ExpensesTab ws={ws} userId={userId} range={range} />}
          </>}
        </main>
      </div>
      {tab !== 'covlo' && hasCovloAccess(ws) && <CovloBubble key={`${userId}:${ws.id}:${scope.branch}:${ws.access?.revision || ''}`} ws={ws} onOpenWorkspace={()=>setTab('covlo')} />}
    </div>
    </WorkspaceHeaderActionsContext.Provider>
  );
}
