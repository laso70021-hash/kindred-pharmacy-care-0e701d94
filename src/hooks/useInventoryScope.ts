import { useOffline } from "@/components/pwa/OfflineProvider";
import { projectOfflineInventory } from "@/lib/offline-inventory";
import { isNetworkFailure } from "@/lib/offline-sync";
import { EntryService } from "@/lib/pharmacy-service";
import type { EntryRow } from "@/lib/entry-model";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { WorkspaceService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import {
  inventoryProducts,
  resolveInventoryBranch,
  workspaceBranchIds,
} from "@/lib/inventory-scope";
import { hasPermission } from "@/lib/access";

// Share selection across tabs, isolated by caller and access configuration.
const EMPTY_CATALOGUE: EntryRow[] = [];
const selections = new Map<string, string>();
const listeners = new Set<() => void>();
const branchGuards = new Map<string, Set<() => boolean>>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useInventoryScope(
  ws: Workspace,
  singleBranch = false,
  loadInventory = true,
  refreshInterval: number | false = false,
  aggregatePermission = "inventory.organization",
) {
  const { user } = useAuth();
  const { operations } = useOffline();
  const qc = useQueryClient();
  const ids = workspaceBranchIds(ws);
  const scopeKey = ids === null ? "business-wide" : ids.join(",");
  const revision = ws.access?.revision ?? "";
  const selectionKey = JSON.stringify([user?.id ?? "", ws.id, ws.role, scopeKey, revision]);
  const selected = useSyncExternalStore(
    subscribe,
    () => selections.get(selectionKey) ?? null,
    () => null,
  );
  const setBranch = (id: string) => {
    if (id ? !branches.some((b) => b.id === id) : !allowAll) return;
    if (id === branch) return;
    if ([...(branchGuards.get(selectionKey) ?? [])].some((guard) => !guard())) return;
    selections.set(selectionKey, id);
    listeners.forEach((listener) => listener());
  };
  const registerBranchGuard = useCallback(
    (guard: () => boolean) => {
      const guards = branchGuards.get(selectionKey) ?? new Set<() => boolean>();
      guards.add(guard);
      branchGuards.set(selectionKey, guards);
      return () => {
        guards.delete(guard);
        if (!guards.size) branchGuards.delete(selectionKey);
      };
    },
    [selectionKey],
  );
  const prefix = ["ws", ws.id] as const;
  const key = (kind: string, branch = "") => [
    ...prefix,
    kind,
    user?.id ?? "",
    ws.role,
    scopeKey,
    revision,
    branch,
  ];
  const branchQuery = useQuery({
    queryKey: key("branches"),
    queryFn: () => WorkspaceService.getBranches(ws.id),
    staleTime: 30_000,
    enabled: !!user,
  });
  const branches = (branchQuery.data ?? []).filter((b) => ids === null || ids.includes(b.id));
  const canAggregate = hasPermission(ws, aggregatePermission, null);
  const resolved = resolveInventoryBranch(
    ids,
    branches,
    selected === "" && !canAggregate ? null : selected,
  );
  const openBranches = branches.filter((b) => b.is_active !== false);
  const branch =
    singleBranch && !openBranches.some((b) => b.id === resolved)
      ? (openBranches.find((b) => b.is_main)?.id ?? openBranches[0]?.id ?? "")
      : resolved;
  const queryIds = branch ? [branch] : canAggregate && branches.length ? ids : [];
  const ready =
    !!user &&
    (branchQuery.isSuccess || (!!branchQuery.data && isNetworkFailure(branchQuery.error)));
  const allowAll = !singleBranch && canAggregate && branches.length > 0;
  const enabled =
    ready && loadInventory && (!ws.access || hasPermission(ws, "inventory.view", branch || null));
  const batchOptions = {
    queryKey: key("batches", branch),
    queryFn: () => WorkspaceService.getBatches(ws.id, queryIds),
    staleTime: 15_000,
    refetchInterval: refreshInterval,
  };
  const productsQuery = useQuery({
    queryKey: key("products", branch),
    queryFn: () => WorkspaceService.getProducts(ws.id, queryIds, () => qc.fetchQuery(batchOptions)),
    enabled,
    refetchInterval: refreshInterval,
  });
  const batchesQuery = useQuery({
    ...batchOptions,
    enabled,
  });
  const error =
    [
      { error: branchQuery.error, data: branchQuery.data },
      ...(loadInventory
        ? [
            { error: productsQuery.error, data: productsQuery.data },
            { error: batchesQuery.error, data: batchesQuery.data },
          ]
        : []),
    ].find(({ error, data }) => error && (!isNetworkFailure(error) || !data))?.error ?? null;
  const savedCatalogue =
    qc.getQueryData<EntryRow[]>(key("entry-products", branch)) ?? EMPTY_CATALOGUE;
  const projection = useMemo(
    () =>
      enabled && !error && productsQuery.data && batchesQuery.data
        ? projectOfflineInventory(
            productsQuery.data,
            batchesQuery.data,
            savedCatalogue.map(EntryService.workspaceProduct),
            operations,
            ws.id,
            branch,
            batchesQuery.dataUpdatedAt,
          )
        : { products: [], batches: [] },
    [
      enabled,
      error,
      productsQuery.data,
      batchesQuery.data,
      batchesQuery.dataUpdatedAt,
      savedCatalogue,
      operations,
      ws.id,
      branch,
    ],
  );
  const products = projection.products;

  // Cancel obsolete reads; their keys never belong to the newly selected scope.
  useEffect(
    () => () => {
      if (!loadInventory) return;
      void qc.cancelQueries({
        queryKey: ["ws", ws.id, "products", user?.id ?? "", ws.role, scopeKey, revision, branch],
        exact: true,
      });
      void qc.cancelQueries({
        queryKey: ["ws", ws.id, "batches", user?.id ?? "", ws.role, scopeKey, revision, branch],
        exact: true,
      });
    },
    [qc, ws.id, user?.id, ws.role, scopeKey, revision, branch, loadInventory],
  );
  return {
    branches,
    branch,
    setBranch,
    registerBranchGuard,
    products,
    batches: projection.batches,
    allowAll,
    key,
    queryIds,
    ready,
    isLoading:
      branchQuery.isPending || (enabled && (productsQuery.isPending || batchesQuery.isPending)),
    error,
  };
}
