import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { shiftWindow } from "@/lib/shifts";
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
  const qc = useQueryClient();
  const [changing, setChanging] = useState(false);
  const [reconcileId, setReconcileId] = useState<string | null>(null);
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
    const snapshot = query.data?.snapshot;
    const deadline = snapshot?.mine?.auto_end_at;
    const untilEnd =
      snapshot && deadline
        ? Date.parse(deadline) - Date.parse(snapshot.server_time) - (performance.now() - received)
        : Infinity;
    const remaining = Math.min(
      received + 90_000 - performance.now(),
      untilEnd > 0 ? untilEnd : Infinity,
    );
    const timer = setTimeout(tick, Math.max(0, Math.ceil(remaining) + 1));
    return () => clearTimeout(timer);
  }, [clock, received, query.data?.snapshot]);
  const age = query.data ? Math.max(0, performance.now() - query.data.received) : 0;
  // performance.now is monotonic: changing the device wall clock cannot alter worked hours.
  const now = query.data ? Date.parse(query.data.snapshot.server_time) + age : null;
  const mine = query.data?.snapshot.mine ?? null;
  const changeShift = async (action: "end" | "continue") => {
    if (changing || !online || !mine || mine.user_id !== userId) return;
    setChanging(true);
    try {
      if (action === "end") {
        await ShiftService.endNow(mine.id);
        setReconcileId(mine.id);
        toast.success("Shift ended. You can finish the cash count in Shifts.");
      } else {
        if (!mine.auto_end_at) throw new Error("Refresh your shift before extending.");
        await ShiftService.extendOwn(mine.id, mine.auto_end_at);
        toast.success("Your shift was extended by 30 minutes.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Refresh your shift and retry.");
    } finally {
      await qc.invalidateQueries({ queryKey: ["shift", pharmacyId] });
      setChanging(false);
    }
  };
  return {
    ...query,
    snapshot: query.data?.snapshot,
    mine,
    changing,
    changeShift,
    window: mine && now !== null ? shiftWindow(mine, now) : null,
    reconcile: query.data?.snapshot.shifts.find(
      (s) => s.id === reconcileId && s.user_id === userId && s.awaiting_declaration,
    ),
    setReconcileId,
    now,
    offline: !online,
    stale: !online || Boolean(query.data && (age > 90_000 || query.isError)),
  };
}
