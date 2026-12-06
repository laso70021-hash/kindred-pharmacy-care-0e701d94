import type { CloudHikeClient } from "@/lib/cloudhike-client.types";
import type { Database } from "@/lib/cloudhike-database.types";
import { forecastRevenue, inventoryRisks, tzDay } from "./covlo-intelligence";

/** No service-role client: permissions and RLS apply to every read. Never include patient records. */
export async function loadCovloContext(
  sb: CloudHikeClient<Database>,
  pharmacyId: string,
  branchId: string | null,
  now = new Date(),
  forecasting = false,
) {
  const allowed = async (permission: string, branch = branchId) => {
    const { data, error } = await (sb.rpc as any)("has_business_permission", {
      _pharmacy: pharmacyId,
      _branch: branch,
      _permission: permission,
    });
    if (error) throw new Error("Could not verify data permissions.");
    return data === true;
  };
  const permissions = Object.fromEntries(
    await Promise.all(
      [
        "products.view",
        "inventory.view",
        "sales.history",
        "prices.selling",
        "reports.finance",
        "procurement.view",
        "prices.buying",
        "prescriptions.view",
        "deliveries.view",
      ].map(async (p) => [p, await allowed(p)]),
    ),
  );
  const businessFinance = branchId === null && (await allowed("reports.finance", null));
  const since = new Date(now.getTime() - 90 * 86400000).toISOString();
  const sources: string[] = [];
  const facts: Record<string, unknown> = {
    generatedAt: now.toISOString(),
    timezone: "Africa/Dar_es_Salaam",
    scope: branchId ? "Selected branch only" : "Authorized business-wide scope",
    currency: "TZS",
    unavailable: [] as string[],
  };
  const unavailable = facts["unavailable"] as string[];
  // Collect all pages up to a documented bound; never claim truncated values are full totals.
  async function pages<T>(
    read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  ): Promise<{ rows: T[]; complete: boolean }> {
    const rows: T[] = [];
    for (let from = 0; from < 10000; from += 500) {
      const result = await read(from, from + 499);
      if (result.error) throw new Error("Could not load authorized business data.");
      rows.push(...(result.data || []));
      if ((result.data?.length || 0) < 500) return { rows, complete: true };
    }
    return { rows, complete: false };
  }
  const salesAllowed = permissions["sales.history"] && permissions["prices.selling"];
  const sales = salesAllowed
    ? await pages<any>((from, to) => {
        let q = sb
          .from("sales")
          .select(
            "id,total,payment_status,payment_method,created_at,sale_items(product_id,quantity)",
          )
          .eq("pharmacy_id", pharmacyId)
          .gte("created_at", since)
          .lt("created_at", now.toISOString())
          .order("created_at")
          .order("id")
          .range(from, to);
        if (branchId) q = q.eq("branch_id", branchId);
        return q;
      })
    : null;
  const daily = new Map<string, number>();
  const units: Record<string, number> = {};
  if (sales) {
    for (const s of sales.rows) {
      const day = tzDay(s.created_at);
      daily.set(day, (daily.get(day) || 0) + Number(s.total));
      for (const i of s.sale_items || [])
        if (i.product_id) units[i.product_id] = (units[i.product_id] || 0) + Number(i.quantity);
    }
    const last30 = sales.rows.filter(
      (s) => new Date(s.created_at).getTime() >= now.getTime() - 30 * 86400000,
    );
    facts["sales"] = {
      periodStart: since,
      periodEnd: now.toISOString(),
      recordCount: sales.rows.length,
      complete: sales.complete,
      revenue30Days: last30.reduce((a, s) => a + Number(s.total), 0),
      revenueToday: sales.rows
        .filter((s) => tzDay(s.created_at) === tzDay(now))
        .reduce((a, s) => a + Number(s.total), 0),
      daily: [...daily].map(([date, revenue]) => ({ date, revenue })),
      note: sales.complete
        ? "Recorded sales, including unpaid sales; revenue is not profit or cash received."
        : "Record limit reached: partial sample only. Full totals and forecasting are unavailable.",
    };
    sources.push("Recorded sales and sale items · selected scope · last 90 days");
    facts["forecast"] =
      forecasting && sales.complete && sales.rows.length
        ? forecastRevenue(
            [...daily].map(([date, revenue]) => ({ date, revenue })),
            tzDay(sales.rows[0].created_at),
            now,
          )
        : {
            available: false,
            reason: forecasting
              ? "Complete sales history is unavailable."
              : "Advanced forecasting requires an eligible subscription plan.",
          };
  } else unavailable.push("Sales and revenue: not included in your permissions.");
  const products =
    permissions["products.view"] && permissions["inventory.view"]
      ? await pages<any>((from, to) =>
          (sb.rpc as any)("workspace_products", {
            _pharmacy: pharmacyId,
            _branches: branchId ? [branchId] : null,
            _catalogue: false,
            _from: from,
            _to: to,
          }),
        )
      : null;
  const batches = products
    ? await pages<any>((from, to) =>
        (sb.rpc as any)("workspace_batches", {
          _pharmacy: pharmacyId,
          _branches: branchId ? [branchId] : null,
          _from: from,
          _to: to,
        }),
      )
    : null;
  if (products && batches) {
    const historyDays =
      sales?.complete && sales.rows.length
        ? Math.min(
            90,
            Math.floor(
              (new Date(tzDay(now)).getTime() -
                new Date(tzDay(sales.rows[0].created_at)).getTime()) /
                86400000,
            ),
          )
        : 0;
    // Current-day sales are omitted from demand rates to align with complete history days.
    const completeUnits: Record<string, number> = {};
    if (sales?.complete)
      for (const s of sales.rows.filter((s) => tzDay(s.created_at) < tzDay(now)))
        for (const i of s.sale_items || [])
          if (i.product_id)
            completeUnits[i.product_id] = (completeUnits[i.product_id] || 0) + Number(i.quantity);
    facts["inventory"] = {
      complete: products.complete && batches.complete,
      products: products.rows.length,
      batches: batches.rows.length,
      risks: inventoryRisks(
        products.rows,
        batches.rows,
        completeUnits,
        forecasting && products.complete && batches.complete ? historyDays : 0,
        now,
      ).slice(0, 100),
      note: "Risk list limited to 100 products. Forecast demand uses complete observed sales days, assumes unchanged demand and excludes expired stock. No recorded sales does not prove dead stock.",
    };
    sources.push("Product catalogue and inventory batches · selected scope · current stock");
  } else unavailable.push("Inventory: not included in your permissions.");
  if (businessFinance) {
    const expenses = await pages<any>((from, to) =>
      sb
        .from("expenses")
        .select("amount,category,expense_date")
        .eq("pharmacy_id", pharmacyId)
        .gte("expense_date", tzDay(new Date(now.getTime() - 30 * 86400000)))
        .order("id")
        .range(from, to),
    );
    const paid =
      sales?.rows.filter(
        (s) =>
          s.payment_status === "paid" &&
          new Date(s.created_at).getTime() >= now.getTime() - 30 * 86400000,
      ) || [];
    facts["finance"] = {
      complete: expenses.complete && !!sales?.complete,
      expenses30Days: expenses.rows.reduce((s, e) => s + Number(e.amount), 0),
      paidSales30Days: sales ? paid.reduce((s, r) => s + Number(r.total), 0) : null,
      note: "Expenses are business-wide. Paid sales minus expenses excludes cost of stock, receivables, payables, tax and other cash movements; it is not net profit or a cash-flow forecast.",
    };
    sources.push("Business-wide expense records · last 30 days");
  } else
    unavailable.push(
      "Business-wide finance and cash flow: select all branches with finance access.",
    );
  if (permissions["prescriptions.view"]) {
    let q = sb
      .from("prescriptions")
      .select("id", { count: "exact", head: true })
      .eq("pharmacy_id", pharmacyId)
      .eq("status", "pending");
    if (branchId) q = q.eq("branch_id", branchId);
    const { count, error } = await q;
    if (error) throw error;
    facts["prescriptions"] = {
      pending: count,
      note: "Count only. Patient details are not shared with the AI.",
    };
    sources.push("Pending prescriptions · selected scope");
  }
  // Organization-level orders require organization-level permissions. Never broaden a branch-only question.
  if (
    !branchId &&
    permissions["procurement.view"] &&
    (permissions["prices.buying"] || permissions["prices.selling"])
  ) {
    const { data, error } = await sb
      .from("wholesale_orders")
      .select("order_number,status,created_at")
      .or(`buyer_pharmacy_id.eq.${pharmacyId},supplier_id.eq.${pharmacyId}`)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw error;
    facts["orders"] = { recent: data, note: "20 most recent authorized orders, not a total." };
    sources.push("Wholesale orders · 20 most recent authorized records");
  } else unavailable.push("Wholesale orders: business-wide procurement access required.");
  return { facts, sources, permissions };
}
