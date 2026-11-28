import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useOnline } from './useOnline';
import { ShiftService } from '@/lib/shift-service';

/** One caller-owned snapshot for personal status, branch teams and the server clock. */
export function useShiftState(pharmacyId: string, userId: string, branchId: string | null = null) {
  const online = useOnline();
  const query = useQuery({
    queryKey: ['shift', pharmacyId, 'snapshot', userId, branchId],
    queryFn: async () => ({ snapshot: await ShiftService.snapshot(pharmacyId, branchId), received: performance.now() }),
    refetchInterval: 30_000, staleTime: 15_000, retry: 1, enabled: Boolean(pharmacyId && userId),
  });
  const [tick, setTick] = useState(0);
  useEffect(() => { const timer = setInterval(() => setTick(t => t + 1), 1000); return () => clearInterval(timer); }, []);
  const age = query.data ? Math.max(0, performance.now() - query.data.received) : 0;
  // performance.now is monotonic: changing the device wall clock cannot alter worked hours.
  const now = query.data ? Date.parse(query.data.snapshot.server_time) + age : null;
  void tick;
  return { ...query, snapshot: query.data?.snapshot, mine: query.data?.snapshot.mine ?? null,
    now, offline: !online, stale: !online || Boolean(query.data && (age > 90_000 || query.isError)) };
}
