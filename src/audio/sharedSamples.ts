import { sharedRevisionWins } from "../game/sharedRevision";
import { assetIsRetired, subscribeAssetRetirements } from "../editor/assetRetirements";
import type { WorldId } from "../game/worlds";

export * from "./soundDefinition";
import type { SoundDefinition } from "./soundDefinition";
export type SharedSample = SoundDefinition & { id: string; world: WorldId; url: string; rev?: number };

let builtins = new Map<string, SharedSample>();
const samples = new Map<string, SharedSample>();
const listeners = new Set<() => void>();
let snapshot: readonly SharedSample[] = [];
const revisionOf = (url: string) => Number(/\/r(\d+)\/sound\.[a-z0-9]+$/.exec(url)?.[1] ?? 0);
export const sharedSample = (id: unknown) => typeof id === "string" ? builtins.get(id) ?? samples.get(id) : undefined;
export const sharedSamples = () => snapshot;
export function subscribeSharedSamples(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function emit() {
  snapshot = [...samples.values(), ...builtins.values()];
  for (const listener of listeners) listener();
}

export function replaceBuiltinSamples(entries: SharedSample[]) {
  if (JSON.stringify([...builtins.values()]) === JSON.stringify(entries)) return;
  builtins = new Map(entries.map(entry => [entry.id, entry]));
  emit();
}

export function registerSharedSamples(entries: Iterable<SharedSample>) {
  let changed = false;
  for (const entry of entries) {
    if (assetIsRetired({ kind: "sound", world: entry.world, id: entry.id })) continue;
    const previous = samples.get(entry.id);
    if (previous && !sharedRevisionWins(entry.rev ?? revisionOf(entry.url), previous.rev ?? revisionOf(previous.url))) continue;
    samples.set(entry.id, entry);
    changed = true;
  }
  if (!changed) return;
  emit();
}

subscribeAssetRetirements(() => {
  let changed = false;
  for (const [id, entry] of samples) {
    if (assetIsRetired({ kind: "sound", world: entry.world, id })) changed = samples.delete(id) || changed;
  }
  if (!changed) return;
  emit();
});
