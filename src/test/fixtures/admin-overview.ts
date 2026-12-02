import type { AdminOverviewProps } from "@/components/dashboard/AdminOverview";
import type {
  Pharmacy,
  SaleTransaction,
  BusinessRegistration,
  UserProfile,
} from "@/lib/pharmacy-types";
export function overviewFixture(): AdminOverviewProps {
  return {
    pharmacies: [
      {
        id: "demo",
        name: "Demo Pharmacy",
        plan: "Professional",
        subscription_status: "active",
        registered_at: "01 Nov 2026",
      } as Pharmacy,
    ],
    users: [{ id: "demo-user", created_at: "2026-11-01T12:00:00Z" } as UserProfile],
    sales: Array.from(
      { length: 12 },
      (_, i) =>
        ({
          id: `sale-${i}`,
          pharmacy_id: "demo",
          pharmacy_name: "Demo Pharmacy",
          total: 10000 + (i % 4) * 30000,
          created_at: `2026-11-${String(i + 1).padStart(2, "0")}T12:00:00Z`,
        }) as SaleTransaction,
    ),
    purchases: [],
    stockAlerts: 4,
    metrics: {
      revenue: 990000,
      revenueError: false,
      requests: 8,
      requestsError: false,
      safety: 0,
      restock: 3,
      recommendationError: false,
      ocr: 13,
      ocrError: false,
    },
    payments: [{ id: "receipt", amount: 990000, confirmedAt: "2026-11-14T12:00:00Z" }],
    dateRange: { preset: "custom", from: "2026-11-01", to: "2026-11-29" },
    features: [
      "Prescription Analysis",
      "Inventory Forecasting",
      "Expiry Prediction",
      "Sales Insights",
      "OCR Import",
      "Fraud Detection",
    ].map((name, i) => ({
      id: `f-${i}`,
      name,
      slug: `feature-${i}`,
      description: "",
      category: "general",
      is_enabled: true,
    })),
    recommendations: ["Review low stock", "Review expiring stock", "Review reorder levels"].map(
      (title, i) => ({
        id: `rec-${i}`,
        title,
        description: "Recorded demo recommendation",
        category: "inventory",
        severity: "action",
        badge_label: "Action",
        badge_color: "action",
        created_at: "2026-11-29",
        status: "pending",
      }),
    ),
    registrations: [
      {
        id: "demo",
        name: "Demo Pharmacy",
        owner_name: "Demo Owner",
        plan_name: "Professional",
        effective_status: "active",
        created_at: "2026-11-01T12:00:00Z",
      } as BusinessRegistration,
    ],
    activity: Array.from({ length: 5 }, (_, i) => ({
      id: `activity-${i}`,
      title: "Recorded demo activity",
      type: "system",
      time: "29 Nov 2026",
    })),
    onNavigate: () => {},
    onToggleFeature: () => {},
    chat: {
      messages: [],
      input: "",
      busy: false,
      onInput: () => {},
      onSubmit: (event) => event.preventDefault(),
      onReset: () => {},
    },
  };
}
