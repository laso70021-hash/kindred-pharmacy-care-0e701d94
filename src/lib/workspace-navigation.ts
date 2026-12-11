/** Keep the requested module when allowed; otherwise open the first granted module. */
export function accessibleWorkspaceTab(
  requested: string,
  modules: readonly { id: string }[],
): string | null {
  return modules.some((module) => module.id === requested) ? requested : (modules[0]?.id ?? null);
}

/** POS is the landing workspace when granted; never grant a module by navigation. */
export function workspaceStartTab() {
  return "pos";
}

export const WORKSPACE_GROUP_ORDER = [
  "Workspace",
  "Sales",
  "Purchasing",
  "Inventory Workspace",
  "Accounting",
  "Reports",
  "Settings",
  "AfyaDawa",
] as const;

const sections: Record<string, string> = {
  pos: "Workspace",
  rx: "Sales",
  overview: "Workspace",
  "cash-sales": "Sales",
  "credit-sales": "Sales",
  "sales-reports": "Sales",
  "delivery-notes": "Sales",
  "sales-returns": "Sales",
  orders: "Sales",
  deliveries: "Sales",
  customers: "Sales",
  "customers-add": "Sales",
  "customers-connected": "Sales",
  "customers-external": "Sales",
  "customers-statements": "Sales",
  purchasing: "Purchasing",
  "purchase-orders": "Purchasing",
  "goods-receiving": "Purchasing",
  "purchase-returns": "Purchasing",
  suppliers: "Purchasing",
  restock: "Purchasing",
  inventory: "Inventory Workspace",
  enterprise: "Inventory Workspace",
  "current-stock": "Inventory Workspace",
  "stock-details": "Inventory Workspace",
  "stock-valuation": "Inventory Workspace",
  "historical-valuation": "Inventory Workspace",
  "price-history": "Inventory Workspace",
  "price-list": "Inventory Workspace",
  "stock-adjustments": "Inventory Workspace",
  "stock-requisitions": "Inventory Workspace",
  "stock-issues": "Inventory Workspace",
  "stock-count": "Inventory Workspace",
  imports: "Inventory Workspace",
  transfers: "Inventory Workspace",
  availability: "Inventory Workspace",
  "stock-alerts": "Inventory Workspace",
  expenses: "Accounting",
  invoices: "Accounting",
  documents: "Accounting",
  payments: "Accounting",
  "petty-cash": "Accounting",
  "vendor-payables": "Accounting",
  reports: "Reports",
  "performance-reports": "Reports",
  "report-sales": "Reports",
  "report-purchasing": "Reports",
  "report-inventory": "Reports",
  "report-accounting": "Reports",
  "ai-reports": "Reports",
  demand: "Reports",
  branches: "Settings",
  staff: "Settings",
  settings: "Settings",
  billing: "Settings",
  categories: "Settings",
};
const order = [
  "pos",
  "overview",
  "cash-sales",
  "credit-sales",
  "rx",
  "delivery-notes",
  "orders",
  "sales-reports",
  "sales-returns",
  "deliveries",
  "customers",
  "customers-add",
  "customers-connected",
  "customers-external",
  "customers-statements",
  "goods-receiving",
  "purchase-returns",
  "purchasing",
  "purchase-orders",
  "restock",
  "suppliers",
  "inventory",
  "current-stock",
  "stock-details",
  "imports",
  "stock-valuation",
  "historical-valuation",
  "price-history",
  "price-list",
  "stock-adjustments",
  "stock-requisitions",
  "stock-issues",
  "transfers",
  "stock-count",
  "stock-alerts",
  "availability",
  "petty-cash",
  "vendor-payables",
  "expenses",
  "invoices",
  "documents",
  "payments",
  "report-sales",
  "report-purchasing",
  "report-inventory",
  "report-accounting",
  "reports",
  "performance-reports",
  "ai-reports",
  "demand",
  "settings",
  "branches",
  "categories",
  "staff",
  "billing",
];

export function arrangeWorkspaceNavigation<T extends { id: string; s: string; label: string }>(
  modules: readonly T[],
  businessType?: "supplier" | "pharmacy",
): T[] {
  return modules
    .map((n) => ({
      ...n,
      s:
        businessType === "pharmacy" && ["orders", "deliveries"].includes(n.id)
          ? "Purchasing"
          : (sections[n.id] ?? "AfyaDawa"),
      label: n.id === "overview" ? "Dashboard" : n.id === "pos" ? "POS" : n.label,
    }))
    .sort((a, b) => {
      const group =
        WORKSPACE_GROUP_ORDER.indexOf(a.s as (typeof WORKSPACE_GROUP_ORDER)[number]) -
        WORKSPACE_GROUP_ORDER.indexOf(b.s as (typeof WORKSPACE_GROUP_ORDER)[number]);
      return (
        group ||
        (order.includes(a.id) ? order.indexOf(a.id) : 999) -
          (order.includes(b.id) ? order.indexOf(b.id) : 999)
      );
    });
}

export const INVENTORY_WORKSPACE_PAGES = {
  "current-stock": { label: "Current stock", permission: "inventory.view" },
  "stock-details": { label: "Stock details / batches", permission: "inventory.view" },
  "stock-valuation": { label: "Stock valuation", permission: "inventory.valuation" },
  "historical-valuation": { label: "Historical valuation", permission: "inventory.valuation" },
  "price-history": { label: "Price history", permission: "inventory.view" },
  "price-list": { label: "Price list", permission: "inventory.view" },
  "stock-adjustments": { label: "Stock adjustment", permission: "inventory.adjust" },
  "stock-requisitions": { label: "Stock requisition", permission: "inventory.transfer" },
  "stock-issues": { label: "Stock issue", permission: "inventory.transfer" },
  "stock-count": { label: "Stock count", permission: "inventory.adjust" },
} as const;
export type InventoryWorkspacePage = keyof typeof INVENTORY_WORKSPACE_PAGES;
