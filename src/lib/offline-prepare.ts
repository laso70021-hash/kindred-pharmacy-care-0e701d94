import { dehydrate, type QueryClient } from "@tanstack/react-query";
import type { Workspace } from "./pharmacy-types";
import { WorkspaceService, EntryService } from "./pharmacy-service";
import { hasPermission } from "./access";
import { workspaceBranchIds } from "./inventory-scope";
import { selectWorkspace } from "./workspace";
import { writeOfflineCache } from "./offline-store";
const kinds = new Set([
  "products",
  "batches",
  "branches",
  "entry-products",
  "entry-refs",
  "expenses",
]);
export const persistableQuery = (key: readonly unknown[]) =>
  key[0] === "workspaces" || (key[0] === "ws" && kinds.has(String(key[2])));

/** The installed app starts at /pharmacy, even if the last visit used ?id=. */
export function cachedWorkspace(
  qc: QueryClient,
  directoryKey: readonly ["workspaces", string, boolean],
  id: string | undefined,
  hostSlug: string | null,
) {
  const active = qc
    .getQueryCache()
    .findAll({ queryKey: [...directoryKey, "active"] })
    .filter((query) => query.queryKey[5] === hostSlug && query.state.status === "success")
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  for (const query of active) {
    const saved = query.state.data as Awaited<ReturnType<typeof WorkspaceService.openWorkspace>>;
    if (
      saved?.ws &&
      (!id || saved.ws.id === id) &&
      (!hostSlug || saved.ws.business_subdomain === hostSlug)
    ) {
      return saved;
    }
  }
  // Older offline preparations stored the full hydrated directory.
  const directory = qc.getQueryData<Workspace[]>(directoryKey);
  return directory ? selectWorkspace(directory, id, hostSlug) : undefined;
}

export async function prepareOfflineWorkspace(qc: QueryClient, userId: string, ws: Workspace) {
  if (!navigator.onLine) throw new Error("Connect to prepare this device.");
  const ids = workspaceBranchIds(ws),
    scope = ids === null ? "business-wide" : ids.join(","),
    revision = ws.access?.revision ?? "";
  const key = (kind: string, branch = "") => [
    "ws",
    ws.id,
    kind,
    userId,
    ws.role,
    scope,
    revision,
    branch,
  ];
  const branches = await qc.fetchQuery({
    queryKey: key("branches"),
    queryFn: () => WorkspaceService.getBranches(ws.id),
  });
  let prepared = 0;
  for (const branch of branches.filter(
    (b) => b.is_active && (ids === null || ids.includes(b.id)),
  )) {
    if (hasPermission(ws, "inventory.view", branch.id)) {
      await qc.fetchQuery({
        queryKey: key("products", branch.id),
        queryFn: () => WorkspaceService.getProducts(ws.id, [branch.id]),
      });
      await qc.fetchQuery({
        queryKey: key("batches", branch.id),
        queryFn: () => WorkspaceService.getBatches(ws.id, [branch.id]),
      });
      prepared++;
    }
    if (
      hasPermission(ws, "products.edit", branch.id) ||
      hasPermission(ws, "products.create", branch.id) ||
      hasPermission(ws, "inventory.receive", branch.id)
    ) {
      await qc.fetchQuery({
        queryKey: key("entry-products", branch.id),
        queryFn: () => EntryService.list(ws.id, "products", branch.id),
      });
      await qc.fetchQuery({
        queryKey: key("entry-refs", branch.id),
        queryFn: () => EntryService.references(ws.id, undefined, branch.id),
      });
    }
    if (
      (ws.role === "owner" || ws.role === "admin" || ws.role === "manager") &&
      hasPermission(ws, "sales.history", branch.id)
    )
      await qc.fetchQuery({
        queryKey: key("sales", branch.id),
        queryFn: () => WorkspaceService.getSales(ws.id, [branch.id]),
      });
  }
  if (hasPermission(ws, "expenses.manage", null))
    await qc.fetchQuery({
      queryKey: ["ws", ws.id, "expenses"],
      queryFn: () => WorkspaceService.getExpenses(ws.id),
    });
  await writeOfflineCache(`queries:blind-v1:${userId}`, {
    savedAt: Date.now(),
    state: dehydrate(qc, {
      shouldDehydrateQuery: (q) => q.state.status === "success" && persistableQuery(q.queryKey),
    }),
  });
  if (navigator.storage?.persist) await navigator.storage.persist().catch(() => false);
  return `${ws.name}: ${prepared} branch inventories saved for offline use. Wait for “Offline app ready” before disconnecting.`;
}
