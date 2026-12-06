export type AdminList =
  | "branches"
  | "customers"
  | "products"
  | "batches"
  | "sales"
  | "purchases"
  | "suppliers"
  | "expenses"
  | "users"
  | "features"
  | "recommendations"
  | "activity"
  | "tickets";
/** Overview totals come from the existing summary RPC, never from partially loaded lists. */
const needs: Record<string, AdminList[]> = {
  dashboard: ["features", "recommendations", "activity"],
  users: ["users"],
  branches: ["branches"],
  products: ["products"],
  inventory: ["batches"],
  orders: ["sales"],
  purchases: ["purchases"],
  customers: ["customers"],
  suppliers: ["suppliers"],
  expenses: ["expenses"],
  reports: ["sales", "purchases", "expenses"],
  "ai-features": ["features"],
  "audit-logs": ["activity"],
  support: ["tickets"],
};
export const adminListNeeds = (section: string): readonly AdminList[] => needs[section] ?? [];
/** In-flight reuse only. Results are never shared across actors or retained as a stale cache. */
export async function shareAdminRead<T>(
  pending: Map<string, Promise<unknown>>,
  actor: string,
  name: AdminList,
  read: () => Promise<T>,
): Promise<T> {
  const key = JSON.stringify([actor, name]);
  let task = pending.get(key) as Promise<T> | undefined;
  if (!task) {
    task = read();
    pending.set(key, task);
  }
  try {
    return await task;
  } finally {
    if (pending.get(key) === task) pending.delete(key);
  }
}
