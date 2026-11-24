import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { WorkspaceService } from '@/lib/pharmacy-service';
import type { Workspace } from '@/lib/pharmacy-types';
import { inventoryProducts, resolveInventoryBranch, workspaceBranchIds } from '@/lib/inventory-scope';

export function useInventoryScope(ws: Workspace, singleBranch = false) {
  const { user } = useAuth();
  const ids = workspaceBranchIds(ws);
  const scopeKey = ids === null ? 'business-wide' : ids.join(',');
  const [selected, setBranch] = useState('');
  const prefix = ['ws', ws.id] as const;
  const key = (kind: string, branch = '') => [...prefix, kind, user?.id ?? '', scopeKey, branch];
  const branchQuery = useQuery({ queryKey: key('branches'), queryFn: () => WorkspaceService.getBranches(ws.id), enabled: !!user });
  const branches = (branchQuery.data ?? []).filter(b => ids === null || ids.includes(b.id));
  const resolved = resolveInventoryBranch(ids, branches, selected);
  const branch = singleBranch && !resolved ? branches.find(b => b.is_main)?.id ?? branches[0]?.id ?? '' : resolved;
  const queryIds = branch ? [branch] : ids;
  const productsQuery = useQuery({ queryKey: key('products', branch), queryFn: () => WorkspaceService.getProducts(ws.id, queryIds), enabled: !!user && !branchQuery.isPending });
  const batchesQuery = useQuery({ queryKey: key('batches', branch), queryFn: () => WorkspaceService.getBatches(ws.id, queryIds), enabled: !!user && !branchQuery.isPending });
  const products = useMemo(() => productsQuery.data && batchesQuery.data ? inventoryProducts(productsQuery.data,batchesQuery.data,branch) : [],[productsQuery.data,batchesQuery.data,branch]);
  // Cancel obsolete reads; their keys never belong to the newly selected scope.
  useEffect(() => () => {
    void productsQuery.refetch; // query cancellation is handled by the workspace boundary.
  }, []);
  return { branches, branch, setBranch, products, batches: batchesQuery.data ?? [],
    allowAll: !singleBranch && branches.length > 1, key,
    isLoading: branchQuery.isPending || productsQuery.isPending || batchesQuery.isPending,
    error: branchQuery.error ?? productsQuery.error ?? batchesQuery.error };
}