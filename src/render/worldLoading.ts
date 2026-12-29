// Whether the 3D view is still behind its loading screen: a story scene keeps its picture up until it is not.
import { useSyncExternalStore } from "react";

let loading = false;
const listeners = new Set<() => void>();
export function setWorldLoading(next: boolean) {
  if (loading === next) return;
  loading = next;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useWorldLoading = () => useSyncExternalStore(subscribe, () => loading);
