import type { BuiltinIndex } from "./builtinTextureIndex";

let index: BuiltinIndex | undefined;
let storeBase = "";
const listeners = new Set<() => void>();
export function subscribeBuiltinIndex(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const currentBuiltinIndex = () => index;
export function installBuiltinIndex(next: BuiltinIndex, base: string) {
  if (index && next.rev <= index.rev) return;
  index = next;
  storeBase = base;
  for (const listener of listeners) listener();
}

export const builtinStoreBase = () => storeBase;
