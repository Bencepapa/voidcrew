// The cells the engine counts as seen from the party (see updateSight in GameViewport and game/visibility.ts): the viewport
// publishes the set whenever it changes, the minimap can show it ("what does the engine see?"). A walls cell counts as seen
// when a sight line reaches it, so the set holds the walls around the visible floor as well.
import { useSyncExternalStore } from "react";
import { profBegin, profEnd } from "./viewport/frameProfiler";

const emptySight: ReadonlySet<string> = new Set();
let current = emptySight;
const listeners = new Set<() => void>();

export function publishSight(cells: ReadonlySet<string>) {
  profBegin("minimapSightPublish");
  current = cells;
  for (const listener of listeners) listener();
  profEnd("minimapSightPublish");
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const subscribeInactive = () => () => {};
const getSight = () => current;
const getEmptySight = () => emptySight;

/** The cells ("x,y") in sight now. */
export function useSightCells(active: boolean): ReadonlySet<string> {
  return useSyncExternalStore(active ? subscribe : subscribeInactive, active ? getSight : getEmptySight);
}
