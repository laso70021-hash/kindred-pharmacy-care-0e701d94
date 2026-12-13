import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useOnline } from "./useOnline";
import { ShiftService } from "@/lib/shift-service";

/** One caller-owned snapshot for personal status, branch teams and the server clock. */
export function useShiftState(
  pharmacyId: string,
  userId: string,
  branchId: string | null = null,
  clock: "live" | "status" = "live",
) {
  const online = useOnline();
  const query = useQuery({
    queryKey: ["shift", pharmacyId, "snapshot", userId, branchId],
    queryFn: async () => ({
      snapshot: await ShiftService.snapshot(pharmacyId, branchId),
      received: performance.now(),
    }),
    refetchInterval: 30_000,
    staleTime: 15_000,
    retry: 1,
    enabled: Boolean(pharmacyId && userId),
  });
  const [, setTick] = useState(0);
  const received = query.data?.received;
  useEffect(() => {
    if (received === undefined) return;
    const tick = () => setTick((t) => t + 1);
    if (clock === "live") {
      const timer = setInterval(tick, 1000);
      return () => clearInterval(timer);
    }
    // Status-only consumers already refresh on each snapshot. Wake once at the
    // stale boundary if refreshes stop, without repainting the whole till each second.
    const remaining = received + 90_000 - performance.now();
    const timer = setTimeout(tick, Math.max(0, Math.ceil(remaining) + 1));
    return () => clearTimeout(timer);
  }, [clock, received]);
  const age = query.data ? Math.max(0, performance.now() - query.data.received) : 0;
  // performance.now is monotonic: changing the device wall clock cannot alter worked hours.
  const now = query.data ? Date.parse(query.data.snapshot.server_time) + age : null;
  return {
    ...query,
    snapshot: query.data?.snapshot,
    mine: query.data?.snapshot.mine ?? null,
    now,
    offline: !online,
    stale: !online || Boolean(query.data && (age > 90_000 || query.isError)),
  };
}
