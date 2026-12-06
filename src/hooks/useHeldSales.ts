import { useEffect, useState } from "react";
import { heldSalesSchema, type HeldSale } from "@/lib/pos-held-sales";

/** Device-session drafts, isolated by actor, tenant, branch and access revision. No patient data. */
export function useHeldSales(scope: string) {
  const key = `afyadawa:held-sales:v1:${scope}`;
  const [state, setState] = useState<{ key: string; rows: HeldSale[] }>({ key: "", rows: [] });
  const [error, setError] = useState("");
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(key);
      const parsed = heldSalesSchema.safeParse(stored ? JSON.parse(stored) : []);
      setState({ key, rows: parsed.success ? parsed.data : [] });
      setError(
        parsed.success ? "" : "Held carts could not be restored. They were not submitted as sales.",
      );
    } catch {
      setState({ key, rows: [] });
      setError("Device session storage is unavailable. Held carts cannot be saved.");
    }
  }, [key]);
  const update = (fn: (rows: HeldSale[]) => HeldSale[]) => {
    if (state.key !== key) throw new Error("Wait for this branch’s held carts to load.");
    const rows = heldSalesSchema.parse(fn(state.rows));
    // Persist before clearing the current cart; a storage failure must never lose a cart.
    sessionStorage.setItem(key, JSON.stringify(rows));
    setState({ key, rows });
    setError("");
  };
  return { rows: state.key === key ? state.rows : [], ready: state.key === key, error, update };
}
