import { usePosMode } from "@/hooks/usePosMode";
import { enterpriseEnabled } from "@/lib/enterprise-elite";
const EnterpriseWorkspace = lazy(() =>
  import("./EnterpriseWorkspace").then((m) => ({ default: m.EnterpriseWorkspace })),
);
import { ModuleSkeleton } from "@/components/common/ModuleSkeleton";
const PrescriptionCaptureLedger = lazy(() =>
  import("./PrescriptionCaptureLedger").then((m) => ({ default: m.PrescriptionCaptureLedger })),
);
const DailyWorkspaceDashboard = lazy(() =>
  import("./DailyWorkspaceDashboard").then((m) => ({ default: m.DailyWorkspaceDashboard })),
);
const BusinessDashboard = lazy(() =>
  import("./BusinessDashboard").then((m) => ({ default: m.BusinessDashboard })),
);
const ProcurementTab = lazy(() =>
  import("./ProcurementTab").then((m) => ({ default: m.ProcurementTab })),
);
const SupplierPurchasingTab = lazy(() =>
  import("./SupplierPurchasingTab").then((m) => ({ default: m.SupplierPurchasingTab })),
);
import type { ProcurementDraftLine } from "@/lib/procurement";
const BusinessBilling = lazy(() =>
  import("@/components/account/BusinessBilling").then((m) => ({ default: m.BusinessBilling })),
);
import { TrialCountdownBadge } from "./TrialCountdownBadge";
import { useWorkspaceSubscription } from "@/hooks/useWorkspaceSubscription";
const WorkspaceSubscriptionCheckout = lazy(() =>
  import("./WorkspaceSubscriptionCheckout").then((m) => ({
    default: m.WorkspaceSubscriptionCheckout,
  })),
);
import { WorkspaceAccessFrame } from "./WorkspaceAccessFrame";
const BusinessSettings = lazy(() =>
  import("./BusinessSettings").then((m) => ({ default: m.BusinessSettings })),
);
import { BusinessOperatingStatus } from "./BusinessOperatingStatus";
import { canManageSubscription } from "@/lib/dashboard-roles";
import { AccessService } from "@/lib/access-service";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MobileNavigation } from "@/components/common/MobileNavigation";
import { PlanFeatureGate } from "./PlanFeatureGate";
const RecordsTab = lazy(() => import("./RecordsTab").then((m) => ({ default: m.RecordsTab })));
const AIReportsTab = lazy(() =>
  import("./AIReportsTab").then((m) => ({ default: m.AIReportsTab })),
);
const SalesReportsTab = lazy(() =>
  import("./SalesReportsTab").then((m) => ({ default: m.SalesReportsTab })),
);
const SupplierManualSalesTab = lazy(() =>
  import("./SupplierManualSalesTab").then((m) => ({ default: m.SupplierManualSalesTab })),
);
const SupplierCustomersTab = lazy(() =>
  import("./SupplierCustomersTab").then((m) => ({ default: m.SupplierCustomersTab })),
);
const ImportsTab = lazy(() => import("./ImportsTab").then((m) => ({ default: m.ImportsTab })));
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ACCOUNT_TYPE_LABELS } from "@/lib/product-categories";
import { BRAND } from "@/lib/brand";
import { useAuth } from "@/hooks/useAuth";
import { useIncomingSupplierOrders } from "@/hooks/useIncomingSupplierOrders";
import { useBusinessChatPresence } from "@/hooks/useBusinessChatPresence";
import { useUnreadBusinessMessages } from "@/hooks/useUnreadBusinessMessages";
const CustomerStatementsTab = lazy(() =>
  import("./CustomerStatementsTab").then((m) => ({ default: m.CustomerStatementsTab })),
);
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import {
  LayoutDashboard,
  GitBranch,
  Users2,
  Boxes,
  DollarSign,
  ChevronDown,
  LogOut,
  AlertTriangle,
  ShoppingCart,
  ClipboardList,
  Store,
  Pill,
  Clock,
  FileText,
  BarChart3,
  PanelLeftClose,
  PanelLeftOpen,
  Expand,
  Minimize2,
  PackagePlus,
  UserRound,
} from "lucide-react";
import type { Workspace } from "@/lib/pharmacy-types";
import {
  can,
  canOrderStock,
  isReadOnly,
  roleLabel,
  STAFF_ROLES,
  type WorkspaceRole,
} from "@/lib/workspace";
import { STATUS_LABELS, expiryReminder } from "@/lib/billing";
import { NotificationBell, type ExtraNotice } from "@/components/common/NotificationBell";
const ReportButton = lazy(() =>
  import("./ReportButton").then((m) => ({ default: m.ReportButton })),
);
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BrandingService, WholesaleService } from "@/lib/pharmacy-service";
import { toast } from "sonner";
import { presetRange, type DateRange } from "@/lib/date-range";
const DateRangeFilter = lazy(() =>
  import("@/components/dashboard/DateRangeFilter").then((m) => ({ default: m.DateRangeFilter })),
);
const BranchesTab = lazy(() => import("./BranchesTab").then((m) => ({ default: m.BranchesTab })));
const StaffTab = lazy(() => import("./StaffTab").then((m) => ({ default: m.StaffTab })));
const InventoryTab = lazy(() =>
  import("./InventoryTab").then((m) => ({ default: m.InventoryTab })),
);
const ExpensesTab = lazy(() => import("./ExpensesTab").then((m) => ({ default: m.ExpensesTab })));
const MarketplaceTab = lazy(() =>
  import("./MarketplaceTab").then((m) => ({ default: m.MarketplaceTab })),
);
import type { ReturnSourceLink } from "@/lib/sales-returns";
const SalesReturnsTab = lazy(() =>
  import("./SalesReturnsTab").then((m) => ({ default: m.SalesReturnsTab })),
);
const OrdersTab = lazy(() => import("./OrdersTab").then((m) => ({ default: m.OrdersTab })));
const loadRetailPos = () => import("./PosTab").then((m) => ({ default: m.PosTab }));
const loadSupplierPos = () =>
  import("./SupplierPosTab").then((m) => ({ default: m.SupplierPosTab }));
const PosTab = lazy(loadRetailPos);
const SupplierPosTab = lazy(loadSupplierPos);
import { SupplierOrderArrival } from "./SupplierOrderArrival";
const BusinessSalesTab = lazy(() =>
  import("./BusinessSalesTab").then((m) => ({ default: m.BusinessSalesTab })),
);
import { dailyCapabilities } from "@/lib/daily-dashboard";
const DispenserTab = lazy(() =>
  import("./DispenserTab").then((m) => ({ default: m.DispenserTab })),
);
const ShiftsTab = lazy(() => import("./ShiftsTab").then((m) => ({ default: m.ShiftsTab })));
import { ShiftReminders, ShiftHeaderWidget } from "./ShiftControl";
const DocumentsTab = lazy(() =>
  import("./DocumentsTab").then((m) => ({ default: m.DocumentsTab })),
);
const StockAlertsTab = lazy(() =>
  import("./StockAlertsTab").then((m) => ({ default: m.StockAlertsTab })),
);
const CovloTab = lazy(() => import("./CovloTab").then((m) => ({ default: m.CovloTab })));
import { SupplierOrderLive } from "@/hooks/useSupplierOrderPush";
import { useWorkspaceOrders } from "@/hooks/useSupplierPosOrders";
import { salesOrderStage } from "@/lib/sales-order-status";
const MarketDemandTab = lazy(() =>
  import("./MarketDemandTab").then((m) => ({ default: m.MarketDemandTab })),
);
const DeliveriesTab = lazy(() =>
  import("./DeliveriesTab").then((m) => ({ default: m.DeliveriesTab })),
);
const TransfersTab = lazy(() =>
  import("./TransfersTab").then((m) => ({ default: m.TransfersTab })),
);
import { ArrowRightLeft } from "lucide-react";
import { Truck } from "lucide-react";
import { TrendingUp } from "lucide-react";
import { Bot } from "lucide-react";
const InventoryAvailability = lazy(() =>
  import("./SupplierPortal").then((m) => ({ default: m.InventoryAvailability })),
);
const SupplierPayments = lazy(() =>
  import("./SupplierPortal").then((m) => ({ default: m.SupplierPayments })),
);
const SupplierReports = lazy(() =>
  import("./SupplierPortal").then((m) => ({ default: m.SupplierReports })),
);
const SupplierNotifications = lazy(() =>
  import("./SupplierPortal").then((m) => ({ default: m.SupplierNotifications })),
);
const BusinessMessagesTab = lazy(() =>
  import("./BusinessMessagesTab").then((m) => ({ default: m.BusinessMessagesTab })),
);
import {
  Bell,
  MessageCircle,
  Wallet,
  Layers,
  Upload,
  Settings as SettingsIcon,
} from "lucide-react";
import { homeFor } from "@/lib/role-home";
import type { RestockPrefill } from "@/lib/supplier-match";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { InventoryBranchSelect } from "./InventoryBranchSelect";
import { AdminWorkspaceBanner } from "./AdminWorkspaceBanner";
import { hasPermission, hasCovloAccess } from "@/lib/access";
import {
  accessibleWorkspaceTab,
  arrangeWorkspaceNavigation,
  INVENTORY_WORKSPACE_PAGES,
  workspaceStartTab,
} from "@/lib/workspace-navigation";
import { WorkspaceNavigation } from "./WorkspaceNavigation";
const OperationalReportsTab = lazy(() =>
  import("./OperationalReportsTab").then((m) => ({ default: m.OperationalReportsTab })),
);
const VendorPayablesTab = lazy(() =>
  import("./VendorPayablesTab").then((m) => ({ default: m.VendorPayablesTab })),
);
const PettyCashTab = lazy(() =>
  import("./PettyCashTab").then((m) => ({ default: m.PettyCashTab })),
);
const InventoryWorkspaceTab = lazy(() =>
  import("./InventoryWorkspaceTab").then((m) => ({ default: m.InventoryWorkspaceTab })),
);
import { WorkspaceModuleBoundary } from "./WorkspaceModuleBoundary";

const sub = () => () => {};

export function PharmacyWorkspace({
  ws: realWs,
  all,
  userId,
  onSwitch,
  onSignOut,
}: {
  ws: Workspace;
  all: Workspace[];
  userId: string;
  onSwitch: (id: string) => void;
  onSignOut: () => void;
}) {
  realWs = useWorkspaceSubscription(realWs);
  // The active workspace query already refreshes this configuration with its access snapshot.
  const enterprise = realWs.enterprise ?? null;
  const enterpriseActive =
    enterprise?.active && (!enterprise.ends_at || Date.parse(enterprise.ends_at) > Date.now());
  realWs = {
    ...realWs,
    enterprise,
    limits: enterpriseActive
      ? {
          max_branches: enterprise.max_branches ?? realWs.limits.max_branches,
          max_employees: enterprise.max_employees ?? realWs.limits.max_employees,
        }
      : realWs.limits,
  };
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState<"desktop" | "mobile" | false>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [restockSupplierSelected, setRestockSupplierSelected] = useState(false);
  const [orderFocused, setOrderFocused] = useState(false);
  const handleOrderSelectionChange = useCallback((selected: boolean) => {
    setOrderFocused(selected);
    if (selected) setSidebarCollapsed(true);
  }, []);
  const [viewAs, setViewAs] = useState<WorkspaceRole | null>(null);
  const [tab, setTabRaw] = useState(workspaceStartTab);
  const posMode = usePosMode(tab);
  const [posOrder, setPosOrder] = useState<{ id: string; version: number }>();
  const purchasingNavigationGuard = useRef<null | (() => boolean)>(null);
  const canLeavePage = () => purchasingNavigationGuard.current?.() ?? true;
  const { data: previewProfiles = [] } = useQuery({
    queryKey: ["access-profiles", realWs.id],
    queryFn: () => AccessService.profiles(realWs.id),
    enabled: (realWs.role === "owner" || realWs.role === "admin") && Boolean(profileOpen || viewAs),
  });
  const previewProfile = previewProfiles.find((p) => p.is_default && p.legacy_role === viewAs);
  const selectionWs: Workspace = {
    ...realWs,
    ...(viewAs
      ? {
          role: viewAs,
          access: {
            permissions: previewProfile?.permissions ?? [],
            branch_permissions: {},
            organization_access: false,
            profile_name: previewProfile?.name ?? roleLabel(viewAs),
            revision: `preview-${viewAs}-${realWs.access?.revision ?? ""}`,
          },
        }
      : {}),
  };
  const singleBranch = [
    "pos",
    "cash-sales",
    "credit-sales",
    "purchase-orders",
    "purchasing",
    "goods-receiving",
    "purchase-returns",
    "imports",
    "enterprise",
    "petty-cash",
    "vendor-payables",
  ].includes(tab);
  const scope = useInventoryScope(
    selectionWs,
    singleBranch,
    false,
    false,
    tab === "reports" || tab.startsWith("report-") ? "reports.view" : "inventory.organization",
  );
  const ws: Workspace = { ...selectionWs, active_branch_id: scope.branch || null };
  useEffect(() => {
    // Fetch only the module here. Branch access still gates mounting and inventory reads.
    if (tab !== "pos" || scope.ready) return;
    const preload = ws.business_type === "supplier" ? loadSupplierPos : loadRetailPos;
    void preload().catch(() => {
      // The lazy import retries on mount and reports failures in WorkspaceModuleBoundary.
    });
  }, [tab, scope.ready, ws.business_type]);
  const canPreview = realWs.role === "owner" || realWs.role === "admin";
  const userMode = ws.role !== "owner" && ws.role !== "admin";
  const isMounted = useSyncExternalStore(
    sub,
    () => true,
    () => false,
  );

  const [selectedCustomer, setSelectedCustomer] = useState<string>();
  const [selectedCustomerOrder, setSelectedCustomerOrder] = useState<string>();
  const [returnSource, setReturnSource] = useState<ReturnSourceLink>();
  const openReturn = (source: ReturnSourceLink) => {
    setReturnSource(source);
    setTabRaw("sales-returns");
  };
  const [ordersSide, setOrdersSide] = useState<"buyer" | "supplier" | undefined>(undefined);
  useEffect(() => {
    const open = () => {
      if (purchasingNavigationGuard.current && !purchasingNavigationGuard.current()) return;
      if (
        window.location.hash === "#imports" ||
        window.location.hash.startsWith("#imports/connected/")
      )
        setTabRaw("imports");
      else if (window.location.hash === "#orders") {
        setSelectedCustomerOrder(undefined);
        setOrdersSide(undefined);
        setTabRaw("orders");
      } else if (window.location.hash === "#sales-returns") {
        setReturnSource(undefined);
        setTabRaw("sales-returns");
      } else if (window.location.hash.startsWith("#shifts/")) setTabRaw("shifts");
      else if (window.location.hash === "#settings/business-hours") setTabRaw("settings");
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  const [alertView, setAlertView] = useState<"restock" | "expiry">("restock");
  useEffect(() => {
    if (tab !== "restock") setRestockSupplierSelected(false);
    if (tab !== "orders") setOrderFocused(false);
  }, [tab]);
  const setTab = (t: string) => {
    if (t !== tab && !canLeavePage()) return;
    if (t !== "restock") setRestockSupplierSelected(false);
    if (t !== "orders" && window.location.hash === "#orders") {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    if (tab === "purchase-orders" && t === "overview") setPurchaseSeed(null);
    if (["sales-returns", "delivery-notes"].includes(t)) setReturnSource(undefined);
    if (t === "orders") {
      setOrdersSide(undefined);
      setSelectedCustomerOrder(undefined);
    }
    if (t.startsWith("stock-alerts")) {
      setAlertView(t.endsWith(":expiry") ? "expiry" : "restock");
      setTabRaw("stock-alerts");
    } else setTabRaw(t);
  };
  const [prefill, setPrefill] = useState<RestockPrefill | null>(null);
  const [purchaseSeed, setPurchaseSeed] = useState<ProcurementDraftLine[] | null>(null);
  const [rxSeed, setRxSeed] = useState<import("@/lib/pharmacy-service").RxItem[] | null>(null);
  const [range, setRange] = useState<DateRange | null>(null);
  useEffect(() => setRange(presetRange("last30")), []);
  const readOnly = isReadOnly(ws.status, ws.role);
  const qc = useQueryClient();
  const { profile } = useAuth();
  const { data: logo } = useQuery({
    queryKey: ["logo", ws.id],
    queryFn: () => BrandingService.getLogoUrl(ws.id),
    enabled: Boolean(profileOpen) && !userMode,
    staleTime: 60_000,
  });
  const uploadLogo = async (f: File | undefined) => {
    if (!f) return;
    try {
      await BrandingService.uploadLogo(ws.id, f);
      toast.success("Logo updated");
      void qc.invalidateQueries({ queryKey: ["logo", ws.id] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    }
  };
  const rem =
    isMounted && ws.role === "owner"
      ? expiryReminder(ws.status === "trial" ? ws.trial_ends_at : ws.subscription_ends_at)
      : null;
  const extra: ExtraNotice[] = rem
    ? [
        {
          id: "expiry",
          kind: "warning",
          link: "/account",
          title:
            rem.level === "expired"
              ? "Your account has expired"
              : `Your ${ws.status === "trial" ? "free trial" : "yearly plan"} ends in ${rem.days} day${rem.days === 1 ? "" : "s"}`,
          body: "Pay the yearly plan to keep using every feature.",
        },
      ]
    : [];
  const modulePermissions: Record<string, string> = {
    overview: "dashboard.view",
    covlo: "ai.use",
    demand: "reports.view",
    orders: "procurement.view",
    inventory: "inventory.view",
    imports: "products.import",
    availability: "inventory.view",
    "rx-capture": "documents.view",
    invoices: "documents.view",
    payments: "reports.finance",
    notifications: "dashboard.view",
    reports: "reports.view",
    "ai-reports": "settings.manage",
    messages: "procurement.view",
    staff: "staff.view",
    transfers: "inventory.transfer",
    branches: "branches.view",
    shifts: "shifts.view",
    settings: "settings.manage",
    pos: "sales.pos",
    rx: "prescriptions.view",
    documents: "documents.view",
    "stock-alerts": "inventory.alerts",
    categories: "products.edit",
    restock: "procurement.manage",
    suppliers: "suppliers.view",
    deliveries: "deliveries.view",
    expenses: "reports.finance",
    "sales-reports": "sales.history",
  };
  const permittedModule = (item: { id: string; show: boolean }) => {
    if (ws.account_type === "other" && ["rx", "rx-capture"].includes(item.id)) return false;
    if (item.id === "enterprise")
      return (
        (enterpriseEnabled(ws.enterprise, "custom_imports") ||
          enterpriseEnabled(ws.enterprise, "custom_pricing")) &&
        hasPermission(ws, "inventory.view", ws.active_branch_id ?? null)
      );
    const customerFinance =
      ws.role === "owner" ||
      ws.role === "admin" ||
      (hasPermission(ws, "reports.finance", null) &&
        (hasPermission(ws, "shifts.finance", null) ||
          (ws.role === "manager" && hasPermission(ws, "shifts.manage", null))));
    if (["cash-sales", "credit-sales"].includes(item.id))
      return (
        ws.business_type === "supplier" &&
        customerFinance &&
        [
          "sales.create",
          "sales.history",
          "sales.payments",
          "prices.selling",
          "procurement.manage",
          "documents.invoice",
        ].every((p) => hasPermission(ws, p, ws.active_branch_id ?? null)) &&
        hasPermission(ws, "crm.view", null) &&
        hasPermission(ws, "sales.history", null) &&
        (item.id !== "credit-sales" ||
          hasPermission(ws, "finance.reconcile", ws.active_branch_id ?? null))
      );
    if (item.id.startsWith("customers"))
      return (
        ws.business_type === "supplier" &&
        customerFinance &&
        hasPermission(ws, "crm.view", null) &&
        hasPermission(ws, "sales.history", null) &&
        (item.id !== "customers-add" || hasPermission(ws, "crm.manage", null))
      );
    if (["sales-returns", "delivery-notes"].includes(item.id))
      return (
        (hasPermission(ws, "sales.history", ws.active_branch_id ?? null) &&
          hasPermission(ws, "prices.selling", ws.active_branch_id ?? null)) ||
        (hasPermission(ws, "procurement.view", ws.active_branch_id ?? null) &&
          hasPermission(ws, "prices.buying", ws.active_branch_id ?? null))
      );
    if (["purchasing", "goods-receiving", "purchase-returns"].includes(item.id))
      return (
        ws.business_type === "supplier" &&
        hasPermission(ws, "procurement.view", ws.active_branch_id ?? null) &&
        hasPermission(ws, "prices.buying", ws.active_branch_id ?? null) &&
        hasPermission(ws, "prices.selling", ws.active_branch_id ?? null)
      );
    if (item.id === "purchase-orders")
      return (
        hasPermission(ws, "procurement.manage", ws.active_branch_id ?? null) &&
        (ws.business_type !== "supplier" ||
          ["procurement.view", "prices.buying", "prices.selling"].every((permission) =>
            hasPermission(ws, permission, ws.active_branch_id ?? null),
          ))
      );
    if (item.id === "rx-capture")
      return (
        (ws.role === "owner" || ws.role === "admin") &&
        hasPermission(ws, "documents.view", ws.active_branch_id ?? null)
      );
    if (item.id === "billing") return ws.role === "owner";
    if (item.id === "sales-reports")
      return dailyCapabilities(ws, ws.active_branch_id ?? null).sales;
    if (item.id === "covlo") return hasCovloAccess(ws);
    if (item.id === "messages") return hasPermission(ws, "procurement.view", null);
    if (!ws.access) return item.show;
    const organization =
      ["settings", "expenses", "ai-reports"].includes(item.id) ||
      (ws.business_type === "supplier" &&
        ["orders", "payments", "reports", "messages", "invoices", "demand"].includes(item.id));
    return hasPermission(
      ws,
      modulePermissions[item.id] ?? "dashboard.view",
      organization ? null : (ws.active_branch_id ?? null),
    );
  };

  const supplierNav = [
    { s: "Main", id: "overview", label: "Overview", Icon: LayoutDashboard, show: true },
    { s: "Main", id: "covlo", label: "Covlo AI", Icon: Bot, show: true },
    { s: "Sales", id: "cash-sales", label: "Cash Sales", Icon: DollarSign, show: true },
    { s: "Sales", id: "credit-sales", label: "Credit Sales", Icon: Wallet, show: true },
    { s: "Sales", id: "pos", label: "Cashier (POS)", Icon: Store, show: can(ws, "sell", "active") },
    {
      s: "Sales",
      id: "sales-reports",
      label: "Sales history",
      Icon: BarChart3,
      show: can(ws, "viewFinance", "active"),
    },
    { s: "Sales", id: "delivery-notes", label: "Delivery Notes", Icon: FileText, show: true },
    { s: "Sales", id: "sales-returns", label: "Sales Return", Icon: FileText, show: true },
    { s: "Sales", id: "orders", label: "Sales Orders", Icon: ShoppingCart, show: true },
    { s: "Sales", id: "deliveries", label: "Deliveries & Tracking", Icon: Truck, show: true },
    { s: "Sales", id: "messages", label: "Messages", Icon: MessageCircle, show: true },
    { s: "Customers", id: "customers", label: "All Customers", Icon: Users2, show: true },
    { s: "Customers", id: "customers-add", label: "Add New Customer", Icon: UserRound, show: true },
    {
      s: "Customers",
      id: "customers-connected",
      label: "Connected Pharmacies",
      Icon: Store,
      show: true,
    },
    {
      s: "Customers",
      id: "customers-external",
      label: "External Customers",
      Icon: Users2,
      show: true,
    },
    {
      s: "Customers",
      id: "customers-statements",
      label: "Customer Statements",
      Icon: FileText,
      show: hasPermission(ws, "finance.reconcile", null),
    },
    {
      s: "PURCHASING ORDERS",
      id: "purchasing",
      label: "Purchase Orders",
      Icon: ShoppingCart,
      show: true,
    },
    {
      s: "PURCHASING ORDERS",
      id: "purchase-orders",
      label: "Purchase approvals",
      Icon: ClipboardList,
      show: true,
    },
    {
      s: "PURCHASING ORDERS",
      id: "goods-receiving",
      label: "Goods Receiving",
      Icon: Boxes,
      show: true,
    },
    {
      s: "PURCHASING ORDERS",
      id: "purchase-returns",
      label: "Purchase Returns",
      Icon: FileText,
      show: true,
    },
    { s: "PURCHASING ORDERS", id: "suppliers", label: "Suppliers", Icon: Store, show: true },
    { s: "Inventory", id: "inventory", label: "Product Catalogue", Icon: Boxes, show: true },
    {
      s: "Inventory",
      id: "availability",
      label: "Inventory Availability",
      Icon: Layers,
      show: true,
    },
    {
      s: "Inventory",
      id: "imports",
      label: "Bulk Import",
      Icon: Upload,
      show: can(ws, "manageStock", "active"),
    },
    {
      s: "Inventory",
      id: "transfers",
      label: "Stock Transfers",
      Icon: ArrowRightLeft,
      show: ws.role !== "delivery_rider",
    },
    { s: "Inventory", id: "branches", label: "Warehouses", Icon: GitBranch, show: true },
    {
      s: "Sales & Finance",
      id: "rx-capture",
      label: "Prescription ledger",
      Icon: Pill,
      show: ws.role === "owner" || ws.role === "admin",
    },
    { s: "Sales & Finance", id: "invoices", label: "Invoices", Icon: FileText, show: true },
    {
      s: "Sales & Finance",
      id: "payments",
      label: "Payments",
      Icon: Wallet,
      show: can(ws, "viewFinance", ws.status),
    },
    { s: "Reports", id: "demand", label: "Market Demand", Icon: TrendingUp, show: true },
    {
      s: "Reports",
      id: "reports",
      label: "Reports",
      Icon: BarChart3,
      show: can(ws, "viewFinance", ws.status),
    },
    {
      s: "Reports",
      id: "ai-reports",
      label: "AI Email Reports",
      Icon: ClipboardList,
      show: ws.role === "owner" || ws.role === "admin",
    },
    {
      s: "Team",
      id: "staff",
      label: "Staff & Roles",
      Icon: Users2,
      show: can(ws, "manageBranches", "active"),
    },
    { s: "Team", id: "shifts", label: "Shifts", Icon: Clock, show: true },
    {
      s: "Settings",
      id: "billing",
      label: "Billing & Subscription",
      Icon: DollarSign,
      show: ws.role === "owner",
    },
    {
      s: "Settings",
      id: "settings",
      label: "All Settings",
      Icon: SettingsIcon,
      show: ws.role === "owner" || ws.role === "admin",
    },
  ].filter(permittedModule);

  const pharmacyNav = [
    {
      s: "Main",
      id: "overview",
      label: homeFor(ws.role) === "business" ? "Overview" : "My Overview",
      Icon: LayoutDashboard,
      show: true,
    },
    { s: "Main", id: "covlo", label: "Covlo AI", Icon: Bot, show: true },
    {
      s: "Sales & Dispensing",
      id: "pos",
      label: "Cashier (POS)",
      Icon: Store,
      show: ws.business_type === "pharmacy" && can(ws, "sell", "active"),
    },
    { s: "Sales & Dispensing", id: "sales-reports", label: "Sales", Icon: BarChart3, show: true },
    {
      s: "Sales & Dispensing",
      id: "rx",
      label: "Prescriptions",
      Icon: Pill,
      show:
        ws.business_type === "pharmacy" &&
        hasPermission(ws, "prescriptions.view", ws.active_branch_id ?? null),
    },
    {
      s: "Sales & Dispensing",
      id: "delivery-notes",
      label: "Delivery Notes",
      Icon: FileText,
      show: true,
    },
    {
      s: "Sales & Dispensing",
      id: "sales-returns",
      label: "Sales & Purchase Returns",
      Icon: FileText,
      show: true,
    },
    { s: "Sales & Dispensing", id: "documents", label: "Documents", Icon: FileText, show: true },
    {
      s: "Orders",
      id: "restock",
      label: "Restock (Suppliers)",
      Icon: ShoppingCart,
      show: ws.business_type === "pharmacy" && canOrderStock(ws),
    },
    {
      s: "Orders",
      id: "orders",
      label: ws.business_type === "supplier" ? "Wholesale orders" : "Supplier orders",
      Icon: ClipboardList,
      show: canOrderStock(ws),
    },
    {
      s: "Orders",
      id: "purchase-orders",
      label: "Purchase approvals",
      Icon: ClipboardList,
      show: true,
    },
    {
      s: "Orders",
      id: "suppliers",
      label: "Suppliers",
      Icon: Store,
      show: can(ws, "manageStock", "active"),
    },
    { s: "Orders", id: "messages", label: "Messages", Icon: MessageCircle, show: true },
    {
      s: "Orders",
      id: "deliveries",
      label: "Deliveries & Tracking",
      Icon: Truck,
      show: ws.business_type === "pharmacy",
    },
    {
      s: "Inventory",
      id: "inventory",
      label: "Medicines catalogue",
      Icon: Boxes,
      show: true,
    },
    { s: "Inventory", id: "stock-alerts", label: "Stock Alerts", Icon: AlertTriangle, show: true },
    {
      s: "Inventory",
      id: "categories",
      label: "Categories",
      Icon: Boxes,
      show: can(ws, "manageStock", "active"),
    },
    {
      s: "Inventory",
      id: "imports",
      label: "Bulk Imports",
      Icon: ClipboardList,
      show: can(ws, "manageStock", "active") || can(ws, "manageStaff", "active"),
    },
    {
      s: "Inventory",
      id: "transfers",
      label: "Stock Transfers",
      Icon: ArrowRightLeft,
      show: ws.role !== "delivery_rider",
    },
    {
      s: "Finance & Reports",
      id: "expenses",
      label: "Expenses",
      Icon: DollarSign,
      show: can(ws, "viewFinance", ws.status),
    },
    { s: "Finance & Reports", id: "reports", label: "Sales Reports", Icon: BarChart3, show: true },
    {
      s: "Finance & Reports",
      id: "ai-reports",
      label: "AI Email Reports",
      Icon: ClipboardList,
      show: ws.role === "owner" || ws.role === "admin",
    },
    { s: "Team & Branches", id: "branches", label: "Branches", Icon: GitBranch, show: true },
    {
      s: "Team & Branches",
      id: "staff",
      label: "Staff & Roles",
      Icon: Users2,
      show: can(ws, "manageBranches", "active"),
    },
    { s: "Team & Branches", id: "shifts", label: "Shifts", Icon: Clock, show: true },
    {
      s: "Settings",
      id: "billing",
      label: "Billing & Subscription",
      Icon: DollarSign,
      show: ws.role === "owner",
    },
    {
      s: "Settings",
      id: "settings",
      label: "All Settings",
      Icon: GitBranch,
      show: ws.role === "owner" || ws.role === "admin",
    },
  ].filter(permittedModule);
  const existingNav = (ws.business_type === "supplier" ? supplierNav : pharmacyNav).map((item) =>
    item.id === "reports"
      ? { ...item, label: "Reports catalogue" }
      : ws.account_type === "other" && item.id === "inventory"
        ? { ...item, label: "Products catalogue" }
        : item,
  );
  const inventoryPages = Object.entries(INVENTORY_WORKSPACE_PAGES)
    .filter(
      ([, page]) =>
        hasPermission(ws, "inventory.view", ws.active_branch_id ?? null) &&
        hasPermission(ws, page.permission, ws.active_branch_id ?? null),
    )
    .map(([id, page]) => ({
      id,
      s: "Inventory",
      label: page.label,
      Icon: Boxes,
      show: true,
    }));
  const accountingPages =
    ws.business_type === "supplier" &&
    !existingNav.some((n) => n.id === "expenses") &&
    hasPermission(ws, "reports.finance", null)
      ? [{ id: "expenses", s: "Accounting", label: "Expenses", Icon: DollarSign, show: true }]
      : [];
  const pettyCashPages =
    hasPermission(ws, "reports.finance", ws.active_branch_id ?? null) &&
    hasPermission(ws, "finance.reconcile", ws.active_branch_id ?? null)
      ? [{ id: "petty-cash", s: "Accounting", label: "Petty cash", Icon: Wallet, show: true }]
      : [];
  const reportPages = hasPermission(ws, "reports.view", ws.active_branch_id ?? null)
    ? [
        {
          id: "report-sales",
          s: "Reports",
          label: "Sales reports",
          Icon: BarChart3,
          show: existingNav.some((n) => n.id === "sales-reports"),
        },
        {
          id: "report-purchasing",
          s: "Reports",
          label: "Purchasing reports",
          Icon: BarChart3,
          show:
            hasPermission(ws, "procurement.view", ws.active_branch_id ?? null) &&
            hasPermission(ws, "prices.buying", ws.active_branch_id ?? null) &&
            (ws.business_type !== "supplier" ||
              hasPermission(ws, "prices.selling", ws.active_branch_id ?? null)),
        },
        {
          id: "report-inventory",
          s: "Reports",
          label: "Inventory reports",
          Icon: BarChart3,
          show: hasPermission(ws, "inventory.view", ws.active_branch_id ?? null),
        },
        {
          id: "report-accounting",
          s: "Reports",
          label: "Accounting reports",
          Icon: BarChart3,
          show: pettyCashPages.length > 0 && hasPermission(ws, "reports.finance", null),
        },
      ].filter((n) => n.show)
    : [];
  const categoryPages =
    !existingNav.some((n) => n.id === "categories") && hasPermission(ws, "products.edit", null)
      ? [{ id: "categories", s: "Settings", label: "Product categories", Icon: Boxes, show: true }]
      : [];
  const secondPhasePages = [
    ...(pettyCashPages.length
      ? [
          {
            id: "vendor-payables",
            s: "Accounting",
            label: "Vendor payables",
            Icon: Wallet,
            show: true,
          },
        ]
      : []),
    ...(existingNav.some((n) => n.id === "reports")
      ? [
          {
            id: "performance-reports",
            s: "Reports",
            label: "Performance reports",
            Icon: BarChart3,
            show: true,
          },
        ]
      : []),
  ];
  const nav = arrangeWorkspaceNavigation(
    [
      ...secondPhasePages,
      ...existingNav,
      ...inventoryPages,
      ...accountingPages,
      ...pettyCashPages,
      ...reportPages,
      ...categoryPages,
      ...[
        {
          id: "enterprise",
          s: "Inventory",
          label: "Product & stock tools",
          Icon: PackagePlus,
          show: true,
        },
      ].filter(permittedModule),
    ],
    ws.business_type,
  );
  const sidebarNav = nav;
  const canViewMessages = nav.some((item) => item.id === "messages");
  const unreadChat = useUnreadBusinessMessages(ws, userId, canViewMessages);
  const unreadMessages =
    canViewMessages && unreadChat.data && !unreadChat.isError
      ? { count: unreadChat.data.total, onOpen: () => setTab("messages") }
      : undefined;
  useBusinessChatPresence(
    ws.id,
    userId,
    nav.some((item) => item.id === "orders" || item.id === "messages"),
  );
  const countIncoming = ws.business_type === "supplier" && nav.some((item) => item.id === "orders");
  const incomingCount = useIncomingSupplierOrders(ws, userId, countIncoming);
  const salesOrders = useWorkspaceOrders(ws, "supplier", countIncoming && scope.ready);
  const newOrders = countIncoming
    ? salesOrders.data?.filter((order) => salesOrderStage(order) === "New orders").length ?? 0
    : 0;
  const incomingOrders =
    countIncoming && incomingCount.data !== undefined && !incomingCount.isError
      ? {
          count: incomingCount.data,
          onOpen: () => {
            if (!canLeavePage()) return;
            setSelectedCustomerOrder(undefined);
            setOrdersSide("supplier");
            setTabRaw("orders");
          },
          onClear: async () => {
            await WholesaleService.acknowledgeOrders(ws.id);
            await qc.invalidateQueries({ queryKey: ["wholesale", "incoming-count"] });
          },
        }
      : undefined;
  // Custom profiles need not include the default dashboard. Reconcile the open
  // module after branch or access changes without granting any new permission.
  const accessibleTab = accessibleWorkspaceTab(tab, nav);
  useEffect(() => {
    if (scope.ready && accessibleTab && accessibleTab !== tab) setTabRaw(accessibleTab);
  }, [scope.ready, accessibleTab, tab]);

  const accountType = ACCOUNT_TYPE_LABELS[realWs.account_type ?? realWs.business_type];
  const displayName = profile?.full_name?.trim() || "User";
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  const navigation = (collapsed = false, surface: "desktop" | "mobile" = "desktop") => (
    <aside className="flex w-full h-full min-h-0 bg-[#192538] text-[#f2f4fc] flex-col shrink-0">
      <div
        className={`flex items-center shrink-0 ${collapsed ? "h-24 flex-col justify-center gap-2" : "pl-5 pr-4 h-[clamp(72px,12dvh,102px)] justify-between gap-2"}`}
      >
        <div className="min-w-0" title={accountType}>
          <img
            src={collapsed ? BRAND.markUrl : BRAND.logoWhiteUrl}
            alt={BRAND.name}
            className={collapsed ? "h-9 w-9 object-contain" : "w-[144px] max-w-full h-auto"}
          />
          <div className={collapsed ? "sr-only" : "mt-1 pl-7 text-xs text-slate-300"}>
            {accountType}
          </div>
        </div>
        <button
          type="button"
          className="hidden xl:inline-flex shrink-0 rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-blue-400"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          onClick={() => setSidebarCollapsed((value) => !value)}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>
      <WorkspaceNavigation
        items={sidebarNav}
        active={tab}
        collapsed={collapsed}
        onNavigate={setTab}
        badges={{
          ...(unreadMessages
            ? {
                messages: {
                  count: unreadMessages.count,
                  label: `${unreadMessages.count} unread messages`,
                },
              }
            : {}),
          ...(newOrders
            ? {
                orders: {
                  count: newOrders,
                  label: `${newOrders} new pharmacy orders`,
                },
              }
            : {}),
        }}
      />
      <div className={collapsed ? "shrink-0 px-2 py-4" : "shrink-0 p-4"}>
        <Popover
          open={profileOpen === surface}
          onOpenChange={(open) => setProfileOpen(open ? surface : false)}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Open profile"
              data-navigation-toggle="true"
              title={collapsed ? displayName : undefined}
              className={`group w-full flex items-center gap-2.5 py-3 text-left rounded-xl border border-white/10 bg-white/[.025] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-violet-400 ${collapsed ? "justify-center" : "px-2.5"}`}
            >
              <Avatar className="size-10 ring-2 ring-white/90">
                {profile?.avatar_url && (
                  <AvatarImage className="object-cover" src={profile.avatar_url} alt="" />
                )}
                <AvatarFallback className="bg-violet-100 text-violet-800 text-sm font-bold">
                  {initials}
                </AvatarFallback>
              </Avatar>
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold truncate text-white">
                      {displayName}
                    </span>
                    <span className="block text-xs truncate text-slate-300">
                      {realWs.access?.profile_name || roleLabel(realWs.role)}
                    </span>
                  </span>
                  <ChevronDown
                    className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180"
                    aria-hidden="true"
                  />
                </>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            side="top"
            sideOffset={8}
            aria-label="User profile"
            className="w-80 max-w-[calc(100vw-24px)] max-h-[min(75dvh,var(--radix-popover-content-available-height))] overflow-y-auto rounded-2xl space-y-4"
          >
            <div>
              <p className="font-bold">{profile?.full_name || "User"}</p>
              <p className="text-xs text-slate-500">
                {realWs.access?.profile_name || roleLabel(realWs.role)}
              </p>
            </div>
            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase text-slate-500">
                {!userMode && logo && (
                  <img className="size-9 object-contain" src={logo} alt="Business logo" />
                )}
                {accountType}
              </div>
              {all.length > 1 ? (
                <select
                  aria-label="Pharmacy"
                  className="w-full rounded-lg border border-slate-200 p-2 text-sm"
                  value={realWs.id}
                  onChange={(e) => {
                    setProfileOpen(false);
                    onSwitch(e.target.value);
                  }}
                >
                  {all.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-sm font-semibold">{realWs.name}</p>
              )}
              {realWs.role === "owner" && !viewAs && (
                <label className="block text-xs text-blue-700 font-semibold cursor-pointer">
                  Change business logo
                  <input
                    type="file"
                    accept="image/*"
                    className="block mt-1 max-w-full text-xs"
                    onChange={(e) => void uploadLogo(e.target.files?.[0])}
                  />
                </label>
              )}
            </div>
            {canPreview && (
              <div className="space-y-2 border-t pt-3">
                <label
                  htmlFor="workspace-role-preview"
                  className="block text-[11px] font-bold uppercase text-slate-500"
                >
                  Role view
                </label>
                <select
                  id="workspace-role-preview"
                  aria-label="Switch role view"
                  title="See the workspace as each role sees it"
                  value={viewAs ?? ""}
                  onChange={(e) => {
                    if (!canLeavePage()) return;
                    setViewAs((e.target.value || null) as WorkspaceRole | null);
                    setTabRaw(workspaceStartTab());
                    setProfileOpen(false);
                  }}
                  className="w-full rounded-lg border border-slate-200 p-2 text-sm"
                >
                  <option value="">{roleLabel(realWs.role)} (full view)</option>
                  {STAFF_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      View as {r.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {realWs.role === "owner" && (
              <section aria-label="Subscription plan" className="space-y-2 border-t pt-3">
                <h2 className="text-[11px] font-bold uppercase text-slate-500">
                  Subscription plan
                </h2>
                <p className="text-sm font-bold">{realWs.plan_name}</p>
                <p className="text-xs text-slate-500">{STATUS_LABELS[realWs.status]}</p>
                <TrialCountdownBadge
                  ws={realWs}
                  userId={userId}
                  onCompletePayment={() => {
                    setProfileOpen(false);
                    setCheckoutOpen(true);
                  }}
                />
                <button
                  type="button"
                  className="text-xs font-bold text-blue-700"
                  onClick={() => {
                    if (!canLeavePage()) return;
                    setViewAs(null);
                    setProfileOpen(false);
                    setTabRaw("billing");
                  }}
                >
                  Manage subscription plan
                </button>
              </section>
            )}
            <div className="space-y-2 border-t pt-3">
              <Link
                to="/account"
                className="block text-sm font-semibold"
                onClick={(event) => {
                  if (!canLeavePage()) event.preventDefault();
                  else setProfileOpen(false);
                }}
              >
                <UserRound className="inline size-4 mr-2" />
                Account &amp; password
              </Link>
              <button
                type="button"
                className="text-sm font-semibold text-red-700"
                onClick={onSignOut}
              >
                <LogOut className="inline size-4 mr-2" />
                Sign out
              </button>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </aside>
  );

  return (
    <div
      style={{ "--workspace-sidebar": sidebarCollapsed ? "72px" : "240px" } as React.CSSProperties}
      className={`af-workspace ${tab === "pos" ? "af-till-page" : ""} ${tab === "restock" && restockSupplierSelected ? "af-restock-focused" : ""} ${tab === "orders" && orderFocused ? "af-order-focused" : ""} min-h-screen bg-[#F4F6FA] text-slate-900 flex font-sans antialiased ${posMode.focused ? "af-pos-focused" : ""}`}
    >
      <div
        className={`af-workspace-sidebar hidden xl:flex fixed inset-y-0 left-0 z-40 h-[100dvh] ${sidebarCollapsed ? "w-[72px]" : "w-60"}`}
      >
        {navigation(sidebarCollapsed)}
      </div>

      <div
        className={`af-workspace-content flex-1 min-w-0 flex flex-col overflow-x-hidden ${sidebarCollapsed ? "xl:ml-[72px]" : "xl:ml-60"}`}
      >
        <div className="af-workspace-admin-banner">
          <AdminWorkspaceBanner
            businessName={realWs.name}
            viewingAsAdmin={realWs.role === "admin"}
          />
        </div>
        <header className="af-workspace-header sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 min-h-16 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <MobileNavigation>{navigation(false, "mobile")}</MobileNavigation>
            <div className="min-w-0 flex-1">
              <h1 className="text-base sm:text-lg font-black text-slate-900 truncate">
                {nav.find((n) => n.id === tab)?.label ?? "Workspace"}
              </h1>
              {["cash-sales", "credit-sales"].includes(tab) && (
                <p
                  className="text-[11px] text-slate-500 truncate"
                  title="Supplier / Sales · Customer invoices use the shared order and fulfillment workflow"
                >
                  Supplier / Sales · Customer invoices use the shared order and fulfillment workflow
                </p>
              )}
            </div>
            <InventoryBranchSelect
              branches={singleBranch ? scope.branches.filter((b) => b.is_active) : scope.branches}
              value={scope.branch}
              onChange={scope.setBranch}
              allowAll={scope.allowAll}
              className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs max-w-44"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
            {scope.ready && !userMode && <BusinessOperatingStatus ws={ws} userId={userId} />}
            {scope.ready && (
              <ShiftHeaderWidget
                compact
                key={`${ws.id}:${userId}`}
                ws={ws}
                userId={userId}
                employeeName={profile?.full_name || "User"}
                onOpen={() => setTab("shifts")}
              />
            )}
            {tab === "pos" && (
              <button
                className="grid size-9 place-items-center rounded-lg bg-white border border-slate-200 hover:text-violet-700"
                title="POS mode"
                aria-label="POS mode"
                onClick={posMode.toggle}
              >
                <Expand size={17} />
              </button>
            )}
            <NotificationBell
              extra={extra}
              incomingOrders={incomingOrders}
              unreadMessages={unreadMessages}
            />
          </div>
        </header>

        <main className={`p-3 sm:p-4 space-y-4 max-w-[1500px] w-full mx-auto ${tab === "restock" && restockSupplierSelected ? "af-restock-focused-main" : ""} ${tab === "orders" && orderFocused ? "af-order-focused-main" : ""}`}>
          {posMode.focused && (
            <div className="af-pos-mode-controls flex items-center justify-end gap-3">
              <span className="mr-auto min-w-0 truncate text-sm font-bold">
                {ws.name} · {scope.branches.find((b) => b.id === scope.branch)?.name}
              </span>
              <button
                className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs font-semibold"
                onClick={posMode.toggle}
              >
                <Minimize2 size={15} />
                Exit POS
              </button>
            </div>
          )}

          {viewAs && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-bold text-amber-900">
              <span>
                Previewing what a {roleLabel(viewAs)} sees. Actions still use your own permissions.
              </span>
              <button
                onClick={() => {
                  if (!canLeavePage()) return;
                  setViewAs(null);
                  setTabRaw(workspaceStartTab());
                }}
                className="px-3 py-1 rounded-lg bg-amber-600 text-white"
              >
                Back to full view
              </button>
            </div>
          )}
          {scope.ready && (
            <ShiftReminders
              ws={{ ...realWs, active_branch_id: scope.branch || null }}
              userId={userId}
              disabled={readOnly}
            />
          )}
          {readOnly && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-rose-900">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4" />
                {ws.status === "pending"
                  ? "Waiting for admin approval — you can look around but not make changes yet."
                  : `This account is ${STATUS_LABELS[ws.status].toLowerCase()}. Everything is read-only until the yearly payment is confirmed.`}
              </div>
              {canManageSubscription(ws.role, ws.access?.permissions) && (
                <Link
                  to="/account"
                  hash={ws.role === "manager" ? `subscription-${ws.id}` : "subscription"}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  {ws.status === "pending" ? "View status" : "Pay yearly"}
                </Link>
              )}
            </div>
          )}
          {checkoutOpen && (
            <WorkspaceModuleBoundary>
              <Suspense fallback={<ModuleSkeleton />}>
                <WorkspaceSubscriptionCheckout
                  ws={ws}
                  userId={userId}
                  onClose={() => setCheckoutOpen(false)}
                />
              </Suspense>
            </WorkspaceModuleBoundary>
          )}
          <WorkspaceAccessFrame expired={ws.status === "expired" && readOnly && tab !== "billing"}>
            {scope.ready && ws.business_type === "supplier" && (
              <SupplierOrderLive ws={ws} userId={userId} />
            )}
            {scope.ready && ws.business_type === "supplier" && nav.some((n) => n.id === "pos") && (
              <SupplierOrderArrival
                ws={ws}
                onCheckout={(id) => {
                  if (!canLeavePage()) return;
                  setPosOrder((old) => ({ id, version: (old?.version ?? 0) + 1 }));
                  setTabRaw("pos");
                }}
              />
            )}
            {!scope.ready ? (
              scope.error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
                >
                  Branch access could not load.{" "}
                  {scope.error instanceof Error ? scope.error.message : "Please try again."}
                  <button
                    type="button"
                    className="ml-3 rounded-lg border px-3 py-2"
                    onClick={() =>
                      void qc.invalidateQueries({ queryKey: ["ws", ws.id, "branches"] })
                    }
                  >
                    Retry branch access
                  </button>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Checking branch access…</p>
              )
            ) : !nav.some((item) => item.id === tab) ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
              >
                Access denied. Your current workspace access does not include this module.
              </div>
            ) : (
              <WorkspaceModuleBoundary key={`${ws.id}:${tab}:${ws.access?.revision ?? ""}`}>
                <Suspense key={tab} fallback={<ModuleSkeleton />}>
                  {tab === "expenses" && (
                    <div className="flex justify-end gap-2">
                      {can(ws, "viewFinance", "active") && <ReportButton ws={ws} range={range} />}
                      <DateRangeFilter value={range} onChange={setRange} />
                    </div>
                  )}
                  {tab === "overview" &&
                    (["owner", "admin", "manager", "inventory_manager"].includes(ws.role) ||
                    (ws.business_type === "supplier" && ws.role !== "delivery_rider") ? (
                      <BusinessDashboard
                        key={`${ws.id}:${ws.role}:${ws.access?.revision ?? ""}`}
                        ws={ws}
                        userId={userId}
                        onNavigate={setTab}
                        allowedTabs={nav.map((n) => n.id)}
                        onCreatePurchase={(lines) => {
                          setPurchaseSeed(lines);
                          setTab("purchase-orders");
                        }}
                      />
                    ) : (
                      <DailyWorkspaceDashboard
                        key={`${ws.id}:${ws.role}:${ws.access?.revision ?? ""}`}
                        ws={ws}
                        userId={userId}
                        onNavigate={setTab}
                        allowedTabs={nav.map((n) => n.id)}
                      />
                    ))}
                  {tab === "purchase-orders" && ws.business_type !== "supplier" && (
                    <ProcurementTab
                      key={`${ws.id}:${ws.role}:${ws.access?.revision ?? ""}`}
                      ws={ws}
                      userId={userId}
                      seed={purchaseSeed}
                      onOrders={() => {
                        setOrdersSide("buyer");
                        setTabRaw("orders");
                      }}
                    />
                  )}
                  {ws.business_type === "supplier" &&
                    [
                      "purchasing",
                      "purchase-orders",
                      "goods-receiving",
                      "purchase-returns",
                    ].includes(tab) && (
                      <SupplierPurchasingTab
                        key={`${ws.id}:${ws.role}:${ws.access?.revision ?? ""}:${scope.branch}:${tab}`}
                        ws={ws}
                        userId={userId}
                        page={
                          tab === "purchase-orders"
                            ? "purchase-approvals"
                            : (tab as "purchasing" | "goods-receiving" | "purchase-returns")
                        }
                        seed={tab === "purchase-orders" ? purchaseSeed : null}
                        navigationGuard={purchasingNavigationGuard}
                        onNavigate={(t) => {
                          setPurchaseSeed(null);
                          setTab(t);
                        }}
                      />
                    )}
                  {tab === "availability" && <InventoryAvailability ws={ws} />}
                  {tab === "payments" && <SupplierPayments ws={ws} />}
                  {tab === "reports" && <OperationalReportsTab ws={ws} />}
                  {tab === "performance-reports" &&
                    (ws.business_type === "supplier" ? (
                      <SupplierReports ws={ws} />
                    ) : (
                      <SalesReportsTab
                        ws={ws}
                        range={range}
                        onRangeChange={setRange}
                        isMounted={isMounted}
                        actions={
                          can(ws, "viewFinance", "active") ? (
                            <ReportButton ws={ws} range={range} />
                          ) : undefined
                        }
                      />
                    ))}
                  {tab === "notifications" && (
                    <SupplierNotifications ws={ws} incomingOrders={incomingOrders} />
                  )}
                  {tab === "messages" && <BusinessMessagesTab ws={ws} />}
                  {tab === "invoices" && (
                    <DocumentsTab ws={ws} onReturn={openReturn} initialType="invoice" />
                  )}
                  {tab === "sales-reports" && (
                    <BusinessSalesTab
                      ws={ws}
                      range={range}
                      onRangeChange={setRange}
                      onReturn={openReturn}
                    />
                  )}
                  {tab === "cash-sales" && (
                    <SupplierManualSalesTab ws={ws} kind="cash" hideHeading onReturn={openReturn} />
                  )}
                  {tab === "credit-sales" && (
                    <SupplierManualSalesTab
                      ws={ws}
                      kind="credit"
                      hideHeading
                      onReturn={openReturn}
                    />
                  )}
                  {tab === "customers-statements" && (
                    <CustomerStatementsTab
                      ws={ws}
                      initialCustomerId={selectedCustomer}
                      onViewOrder={(id) => {
                        setSelectedCustomerOrder(id);
                        setOrdersSide("supplier");
                        setTabRaw("orders");
                      }}
                    />
                  )}
                  {tab.startsWith("customers") && tab !== "customers-statements" && (
                    <SupplierCustomersTab
                      key={`${tab}:${selectedCustomer ?? ""}`}
                      ws={ws}
                      initialCustomerId={selectedCustomer}
                      onStatement={(id) => {
                        setSelectedCustomer(id);
                        setTab("customers-statements");
                      }}
                      onViewOrder={(id) => {
                        setSelectedCustomerOrder(id);
                        setOrdersSide("supplier");
                        setTabRaw("orders");
                      }}
                      initial={
                        tab === "customers-add"
                          ? "add"
                          : tab === "customers-connected"
                            ? "connected"
                            : tab === "customers-external"
                              ? "external"
                              : "all"
                      }
                    />
                  )}
                  {tab === "ai-reports" && (
                    <PlanFeatureGate ws={ws} feature="ai">
                      <AIReportsTab ws={ws} />
                    </PlanFeatureGate>
                  )}
                  {tab === "imports" && <ImportsTab ws={ws} />}
                  {tab === "enterprise" && <EnterpriseWorkspace ws={ws} />}
                  {(["suppliers", "categories"] as const).map(
                    (module) =>
                      tab === module && <RecordsTab key={module} ws={ws} module={module} />,
                  )}
                  {tab === "settings" && (
                    <BusinessSettings
                      ws={ws}
                      all={all}
                      onSwitch={onSwitch}
                      onNavigate={setTab}
                      allowedTabs={nav.map((n) => n.id)}
                    />
                  )}
                  {(["sales", "purchasing", "inventory", "accounting"] as const).map(
                    (group) =>
                      tab === `report-${group}` && (
                        <OperationalReportsTab
                          key={`${ws.id}:${group}`}
                          ws={ws}
                          initialGroup={group}
                        />
                      ),
                  )}
                  {tab === "vendor-payables" && (
                    <VendorPayablesTab
                      key={`${ws.id}:${scope.branch}`}
                      ws={ws}
                      onOpenOrder={(id) => {
                        setOrdersSide("buyer");
                        setSelectedCustomerOrder(id);
                        setTabRaw("orders");
                      }}
                    />
                  )}
                  {tab === "petty-cash" && (
                    <PettyCashTab key={`${ws.id}:${scope.branch}`} ws={ws} />
                  )}
                  {Object.hasOwn(INVENTORY_WORKSPACE_PAGES, tab) && (
                    <InventoryWorkspaceTab
                      key={`${ws.id}:${tab}`}
                      ws={ws}
                      userId={userId}
                      page={tab as keyof typeof INVENTORY_WORKSPACE_PAGES}
                    />
                  )}
                  {tab === "inventory" && (
                    <InventoryTab
                      initialView={ws.business_type === "pharmacy" ? "table" : "grid"}
                      ws={ws}
                      userId={userId}
                      onImport={
                        nav.some((item) => item.id === "imports")
                          ? () => setTab("imports")
                          : undefined
                      }
                    />
                  )}
                  {tab === "stock-alerts" && (
                    <StockAlertsTab
                      key={alertView}
                      ws={ws}
                      initialView={alertView}
                      onOrder={
                        ws.business_type === "pharmacy" && canOrderStock(ws)
                          ? (p?: RestockPrefill) => {
                              setPrefill(p ?? null);
                              setTab("restock");
                            }
                          : undefined
                      }
                    />
                  )}
                  {tab === "pos" && ws.business_type === "supplier" && (
                    <SupplierPosTab
                      ws={ws}
                      initialOrder={posOrder?.id}
                      openVersion={posOrder?.version}
                      canCreateWholesale={
                        [
                          "sales.create",
                          "sales.payments",
                          "procurement.manage",
                          "documents.invoice",
                          "prices.selling",
                        ].every((p) => hasPermission(ws, p, ws.active_branch_id ?? null, true)) &&
                        hasPermission(ws, "crm.view", null)
                      }
                      onNavigate={setTab}
                      onReview={(id) => {
                        setOrdersSide("supplier");
                        setSelectedCustomerOrder(id);
                        setTabRaw("orders");
                      }}
                    />
                  )}
                  {tab === "pos" && ws.business_type !== "supplier" && (
                    <PosTab
                      ws={ws}
                      onNavigate={setTab}
                      onPrescription={
                        nav.some((n) => n.id === "rx")
                          ? (items) => {
                              setRxSeed(items);
                              setTab("rx");
                            }
                          : undefined
                      }
                    />
                  )}
                  {tab === "billing" && ws.role === "owner" && (
                    <BusinessBilling pharmacyId={ws.id} userId={userId} />
                  )}
                  {tab === "demand" && (
                    <PlanFeatureGate ws={ws} feature="forecasting">
                      <MarketDemandTab ws={ws} />
                    </PlanFeatureGate>
                  )}
                  {tab === "covlo" && (
                    <PlanFeatureGate ws={ws} feature="covlo">
                      <CovloTab ws={ws} userId={userId} />
                    </PlanFeatureGate>
                  )}
                  {tab === "rx-capture" && <PrescriptionCaptureLedger ws={ws} />}
                  {tab === "rx" && (
                    <DispenserTab
                      ws={ws}
                      userId={userId}
                      initialItems={rxSeed}
                      onClearInitial={() => setRxSeed(null)}
                    />
                  )}
                  {tab === "restock" && (
                    <MarketplaceTab
                      key={prefill?.name ?? "all"}
                      ws={ws}
                      userId={userId}
                      prefill={prefill}
                      onClearPrefill={() => setPrefill(null)}
                      onSupplierSelectionChange={(selected) => {
                        setRestockSupplierSelected(selected);
                        if (selected) setSidebarCollapsed(true);
                      }}
                      onOrdered={() => {
                        setPrefill(null);
                        setTab("orders");
                      }}
                    />
                  )}
                  {tab === "orders" && (
                    <OrdersTab
                      key={`${ordersSide ?? "default"}:${selectedCustomerOrder ?? ""}`}
                      ws={ws}
                      initialOrderId={selectedCustomerOrder}
                      lockSide={ws.business_type === "supplier"}
                      onReturn={openReturn}
                      onOrderSelectionChange={handleOrderSelectionChange}
                      {...(ordersSide ? { initialSide: ordersSide } : {})}
                    />
                  )}
                  {["sales-returns", "delivery-notes"].includes(tab) && (
                    <SalesReturnsTab
                      key={`${tab}:${returnSource?.channel ?? ""}:${returnSource?.id ?? ""}`}
                      ws={ws}
                      mode={tab === "delivery-notes" ? "delivery-notes" : "returns"}
                      initialSource={returnSource}
                      onOpenOrder={(id, side) => {
                        setSelectedCustomerOrder(id);
                        setOrdersSide(side);
                        setTabRaw("orders");
                      }}
                      onSalesHistory={() => setTab("sales-reports")}
                      onDeliveryNotes={() => setTab("delivery-notes")}
                    />
                  )}
                  {tab === "deliveries" && <DeliveriesTab ws={ws} />}
                  {tab === "branches" && <BranchesTab ws={ws} />}
                  {tab === "staff" && <StaffTab ws={ws} />}
                  {tab === "documents" && <DocumentsTab ws={ws} onReturn={openReturn} />}
                  {tab === "shifts" && <ShiftsTab ws={ws} userId={userId} />}
                  {tab === "transfers" && <TransfersTab ws={ws} userId={userId} />}
                  {tab === "expenses" && <ExpensesTab ws={ws} userId={userId} range={range} />}
                </Suspense>
              </WorkspaceModuleBoundary>
            )}
          </WorkspaceAccessFrame>
        </main>
      </div>
    </div>
  );
}
