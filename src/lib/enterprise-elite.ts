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
