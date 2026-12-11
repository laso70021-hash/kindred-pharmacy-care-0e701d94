export const ENTERPRISE_FEATURES = {
  custom_imports: "Custom product and stock imports",
  custom_pricing: "Retail and wholesale pricing workspace",
  import_ai: "OCR and AI import matching",
  forecasting: "Supplier demand forecasting",
  ai: "AI email reports",
  delivery: "Delivery management",
} as const;
export type EnterpriseFeature = keyof typeof ENTERPRISE_FEATURES;
export const BUSINESS_CATEGORIES = ["Cosmetics", "Medicine", "Other"] as const;
export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];
export interface EnterpriseConfiguration {
  business_id: string;
  active: boolean;
  ends_at: string | null;
  features: EnterpriseFeature[];
  max_branches: number | null;
  max_employees: number | null;
  ai_monthly_tokens: number | null;
  price_tzs: number | null;
  billing_period: "monthly" | "annual" | "custom";
  retail_markup: number;
  wholesale_markup: number;
  allow_price_override: boolean;
  code_mode: "sku" | "external";
  note: string;
  revision: number;
}
export interface EnterpriseBusiness {
  id: string;
  name: string;
  business_type: "pharmacy" | "supplier";
  account_type: string;
  business_category: string;
  plan_slug?: string;
  configuration: EnterpriseConfiguration | null;
}
export function emptyEnterprise(business: string): EnterpriseConfiguration {
  return {
    business_id: business,
    active: false,
    ends_at: null,
    features: [],
    max_branches: null,
    max_employees: null,
    ai_monthly_tokens: null,
    price_tzs: null,
    billing_period: "annual",
    retail_markup: 0,
    wholesale_markup: 0,
    allow_price_override: true,
    code_mode: "external",
    note: "",
    revision: 0,
  };
}
export const priceFromMarkup = (cost: number, markup: number) =>
  Math.round(cost * (1 + markup / 100) * 100) / 100;
/** Saving an agreement assigns it; activation is not a separate administrator action. */
export const hasEnterpriseAgreement = (config: EnterpriseConfiguration) =>
  config.features.length > 0 ||
  !!config.ends_at ||
  config.price_tzs !== null ||
  config.max_branches !== null ||
  config.max_employees !== null ||
  config.ai_monthly_tokens !== null;
export const markupFromPrice = (cost: number, price: number): number | null =>
  cost > 0 ? ((price - cost) / cost) * 100 : null;
export const enterpriseEnabled = (
  config: EnterpriseConfiguration | null | undefined,
  feature: EnterpriseFeature,
  now = Date.now(),
) =>
  !!config?.active &&
  (!config.ends_at || Date.parse(config.ends_at) > now) &&
  config.features.includes(feature);
export const ENTERPRISE_IMPORT_COLUMNS = {
  products: ["Product Name", "Barcode", "Category", "Min Stock", "Type"],
  stock: ["Code", "Product Name", "Buy Price", "Sell Price", "Quantity"],
} as const;
export type EnterpriseImportKind = keyof typeof ENTERPRISE_IMPORT_COLUMNS;
/** A known template is selected as a whole, never mapped through the generic entry model. */
export function matchingEnterpriseTemplate(
  headers: readonly string[],
): EnterpriseImportKind | null {
  return (
    (Object.keys(ENTERPRISE_IMPORT_COLUMNS) as EnterpriseImportKind[]).find(
      (kind) =>
        headers.length === ENTERPRISE_IMPORT_COLUMNS[kind].length &&
        headers.every(
          (header, i) =>
            header.trim().toLowerCase() === ENTERPRISE_IMPORT_COLUMNS[kind][i]?.toLowerCase(),
        ),
    ) ?? null
  );
}
export function enterpriseTemplatePreviewValues(
  kind: EnterpriseImportKind,
  row: {
    name: string;
    code: string;
    cost: number | null;
    retail: number | null;
    quantity: number | null;
    barcode?: string | null;
    category?: string | null;
    min_stock?: number | null;
  },
  source: Record<string, string>,
) {
  return kind === "products"
    ? [
        row.name,
        row.barcode ?? source["Barcode"] ?? "",
        row.category ?? source["Category"] ?? "",
        row.min_stock ?? source["Min Stock"] ?? "",
        source["Type"] || "Stockable",
      ]
    : [
        row.code,
        row.name,
        row.cost ?? source["Buy Price"] ?? "",
        row.retail ?? source["Sell Price"] ?? "",
        row.quantity ?? source["Quantity"] ?? "",
      ];
}
