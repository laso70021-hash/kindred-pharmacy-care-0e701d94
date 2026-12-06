import { useSyncExternalStore } from 'react';
import { isNewStock } from '@/lib/new-stock';
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let now = Date.now();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (!timer) { now = Date.now(); timer = setInterval(() => { now = Date.now(); listeners.forEach(fn => fn()); }, 60000); }
  return () => { listeners.delete(listener); if (!listeners.size && timer) { clearInterval(timer); timer = undefined; } };
};
export function ProductNewBadge({ product }: { product: { stock: number; new_stock_until?: string | null } }) {
  const clock = useSyncExternalStore(subscribe, () => now, () => 0);
  return clock && isNewStock(product, clock) ? <span className="inline-flex rounded-full bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-blue-700" title="Received within the last 15 days">New</span> : null;
}
