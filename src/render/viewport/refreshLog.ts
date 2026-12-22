// What the scene did about each change, for the debug view "show refreshes" (see RefreshDebugOverlay): taken over in place,
// or everything built again and why. The last few are kept whether it is on or not, so turning it on shows them.

export type RefreshKind = "map" | "mapEdit" | "setting" | "files" | "tuning" | "texture" | "depth" | "newTexture" | "prop" |
  "actor" | "item" | "door" | "puddle" | "decal" | "removed" | "loading" | "debugView" | "other";
export interface RefreshCause { kind: RefreshKind; id?: string }
export interface RefreshEntry {
  serial: number;
  build: boolean;
  causes: readonly RefreshCause[];
  // how long the build took, once it is done
  ms?: number;
}

const KEEP = 6;
let on = false;
let entries: readonly RefreshEntry[] = [];
let serial = 0;
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };

export const refreshDebugOn = () => on;
export function setRefreshDebug(value: boolean) { on = value; emit(); }
export const refreshEntries = () => entries;
export function subscribeRefreshLog(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function logRefresh(build: boolean, causes: readonly RefreshCause[]): number {
  entries = [{ serial: ++serial, build, causes }, ...entries].slice(0, KEEP);
  emit();
  return serial;
}
export function refreshDone(id: number, ms: number) {
  if (!entries.some(entry => entry.serial === id)) return;
  entries = entries.map(entry => entry.serial === id ? { ...entry, ms } : entry);
  emit();
}

/** What made the scene be built again: the difference between what the last build and this one were made from. */
export function buildCauses(before: BuildInputs | undefined, now: BuildInputs, told: readonly RefreshCause[]): RefreshCause[] {
  if (!before || before.mapId !== now.mapId) return [{ kind: "map", id: now.mapId }];
  const causes: RefreshCause[] = [];
  if (before.map !== now.map) causes.push({ kind: "mapEdit" });
  for (const [key, value] of Object.entries(now.settings)) if (!Object.is(before.settings[key], value)) causes.push({ kind: "setting", id: key });
  if (before.refresh !== now.refresh) causes.push(...told);
  return causes.length ? causes : [{ kind: "other" }];
}
export interface BuildInputs { mapId: string; map: unknown; settings: Readonly<Record<string, unknown>>; refresh: number }
