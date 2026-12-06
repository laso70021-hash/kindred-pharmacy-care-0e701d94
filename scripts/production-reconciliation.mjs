import { createHash } from "node:crypto";
export const stable = (value) =>
  JSON.stringify(
    value && typeof value === "object"
      ? Array.isArray(value)
        ? value.map((x) => JSON.parse(stable(x)))
        : Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((k) => [k, JSON.parse(stable(value[k]))]),
          )
      : value,
  );
export const digest = (value) =>
  createHash("sha256")
    .update(typeof value === "string" || value instanceof Uint8Array ? value : stable(value))
    .digest("hex");
export function reconcileRows({ table, source, operational, keys, removedIds = [], removedOrder }) {
  if (!keys.length) throw Error("Primary keys required for reconciliation: " + table);
  const key = (row) => stable(keys.map((k) => row[k]));
  const removed = new Set(removedIds);
  const isRemoved = (row) =>
    removed.has(row.id) ||
    (table === "public.wholesale_orders" && row.order_number === removedOrder?.number) ||
    ([
      "public.notifications",
      "public.wholesale_order_reads",
      "public.wholesale_order_allocations",
      "public.wholesale_order_items",
      "public.wholesale_order_events",
      "public.stock_movements",
    ].includes(table) &&
      removedOrder &&
      (JSON.stringify(row).includes(removedOrder.id) ||
        JSON.stringify(row).includes(removedOrder.number)));
  const current = new Map(operational.map((r) => [key(r), r]));
  const rows = new Map(),
    changes = [];
  for (const row of source) {
    const id = key(row);
    if (isRemoved(row)) {
      changes.push({ key: id, action: "exclude-authorized-demo" });
      continue;
    }
    if (table === "public.user_roles" && !current.has(id)) {
      changes.push({ key: id, action: "superseded-role-assignment" });
      continue;
    }
    rows.set(id, row);
  }
  for (const row of operational) {
    if (isRemoved(row))
      throw Error("Previously removed demo data reappeared in operational records");
    const id = key(row),
      prior = rows.get(id);
    if (!prior) {
      rows.set(id, row);
      changes.push({ key: id, action: "retain-operational-addition" });
    } else {
      const fields = Object.keys(row).filter((k) => stable(row[k]) !== stable(prior[k]));
      if (fields.length) {
        rows.set(id, { ...prior, ...row });
        changes.push({
          key: id,
          action: "reconcile-current-operational-version",
          fields,
          before: digest(prior),
          after: digest({ ...prior, ...row }),
        });
      }
    }
  }
  return {
    rows: [...rows.values()],
    changes,
    sourceCount: source.length,
    operationalCount: operational.length,
  };
}
