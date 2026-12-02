import type { SupabaseClient } from "@supabase/supabase-js";
import type { EntryRow, EntryReferences } from "./entry-model";
/** Permission-aware repository for Smart Import. Uses the caller's RLS client only. */
export async function smartImportRepository(
  sb: SupabaseClient,
  userId: string,
  pharmacyId: string,
  branchId: string,
) {
  const { requireCovloScope } = await import("./covlo-scope.server");
  const access = await requireCovloScope(sb, userId, pharmacyId, branchId);
  if (!access.canImport) throw new Error("Inventory import permission denied for this branch.");
  const { requirePlanFeature } = await import("./plan-access.server");
  await requirePlanFeature(sb, pharmacyId, "import_ai");
  const [branch, categories, suppliers] = await Promise.all([
    sb
      .from("branches")
      .select("id,code,is_active")
      .eq("pharmacy_id", pharmacyId)
      .eq("id", branchId)
      .single(),
    sb.from("categories").select("id,name").eq("pharmacy_id", pharmacyId).eq("is_active", true),
    sb.from("suppliers").select("id,name").eq("pharmacy_id", pharmacyId).eq("is_active", true),
  ]);
  if (
    branch.error ||
    categories.error ||
    suppliers.error ||
    !branch.data?.is_active ||
    !branch.data.code?.trim()
  )
    throw new Error("Could not verify branch and inventory references.");
  const references: EntryReferences = {
    category_name: (categories.data ?? []).map((row) => ({ value: row.name, label: row.name })),
    supplier_name: (suppliers.data ?? []).map((row) => ({ value: row.name, label: row.name })),
    branch_code: [{ value: branch.data.code, label: branch.data.code }],
  };
  const products: EntryRow[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await sb.rpc("workspace_products", {
      _pharmacy: pharmacyId,
      _catalogue: true,
      _from: from,
      _to: from + 999,
    });
    if (error) throw new Error("Could not read authorized inventory.");
    for (const product of (data ?? []) as Record<string, unknown>[]) {
      const mapped: EntryRow = Object.fromEntries(
        Object.entries(product).map(([key, value]) => [key, value == null ? "" : String(value)]),
      );
      mapped["category_name"] =
        categories.data?.find((row) => row.id === product["category_id"])?.name ?? "";
      mapped["supplier_name"] =
        suppliers.data?.find((row) => row.id === product["supplier_id"])?.name ?? "";
      products.push(mapped);
    }
    if ((data ?? []).length < 1000)
      return { products, references, branchCode: branch.data.code, access };
  }
  throw new Error("Inventory catalogue exceeds this import request limit.");
}
