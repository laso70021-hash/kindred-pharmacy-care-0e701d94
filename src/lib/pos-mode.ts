import { useSyncExternalStore } from "react";

const sessions = new Set<symbol>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const notify = () => listeners.forEach((listener) => listener());

export function enterPosMode() {
  const session = Symbol("POS");
  sessions.add(session);
  notify();
  return () => {
    sessions.delete(session);
    notify();
  };
}

export function usePosMode() {
  return useSyncExternalStore(
    subscribe,
    () => sessions.size > 0,
    () => false,
  );
}
