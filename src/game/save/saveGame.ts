// Saving and loading as the screens see it: the list of saves, a save made now, one loaded. What there is to save comes
// from the running game (useSaves.ts).
import { useSyncExternalStore } from "react";
import { MAPS } from "../map";
import { crewOf } from "../crew";
import { getMeta } from "../meta";
import { weaponInWorld } from "../weapons";
import type { WorldId } from "../worlds";
import { bootSave, leaveForBoot, leaveForNew } from "./boot";
import { mergeMeta, newGameMeta, outdatedAutosaves, SAVE_VERSION, type SaveGame } from "./saveFormat";
import { saveStore } from "./saveStore";

export type SaveContent = Omit<SaveGame, "v" | "id" | "kind" | "at" | "meta">;

let source: (() => SaveContent | null) | null = null;
/** `source`: the game as it is now, or null while it can't be saved (a talk, a lift ride, the editor...). */
export function setSaveSource(next: typeof source) {
  source = next;
  notify();
}
export const canSaveNow = (): boolean => !!source?.();

let saves: readonly SaveGame[] = [];
let listed = false;
const listeners = new Set<() => void>();
const notify = () => { for (const listener of listeners) listener(); };
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (!listed) void refresh();
  return () => void listeners.delete(listener);
};
async function refresh() {
  listed = true;
  try {
    saves = await saveStore.all();
  } catch (error) {
    // (no database - a private window that forbids it: nothing to load)
    console.warn("[saves] can't be read:", error);
  }
  notify();
}
/** The saves of every world, newest first. */
export const useSaveList = () => useSyncExternalStore(subscribe, () => saves);

async function write(id: string, kind: SaveGame["kind"]): Promise<boolean> {
  const content = source?.();
  if (!content) return false;
  // (a copy: the game goes on while it is written)
  const save: SaveGame = structuredClone({ v: SAVE_VERSION, id, kind, at: Date.now(), meta: getMeta(), ...content });
  await saveStore.put(save);
  await refresh();
  if (kind === "auto") {
    const old = outdatedAutosaves(saves, save.world);
    for (const gone of old) await saveStore.remove(gone);
    if (old.length) await refresh();
  }
  return true;
}

/** False: the game can't be saved now. Rejects when it could not be written. `over`: the save to replace. */
export const saveNow = (over?: string) => write(over ?? `manual-${crypto.randomUUID()}`, "manual");

// (one autosave for each start of the page, so an earlier play's is not lost to a new one)
const session = Date.now().toString(36);
export const autosave = (world: WorldId) => write(`auto-${world}-${session}`, "auto");

export async function deleteSave(id: string) {
  await saveStore.remove(id);
  await refresh();
}

/** Starts the page anew from this save. The game being left is autosaved first, if it can be and `keep` asks for it. */
export async function loadSave(save: SaveGame, keep: WorldId | null) {
  if (keep) await autosave(keep).catch(error => console.warn("[saves] autosave failed:", error));
  leaveForBoot(save, mergeMeta(save.meta, getMeta(), save.world, id => MAPS[id]?.world));
  const url = new URL(location.href);
  for (const gone of ["seed", "edit", "mode", "editor"]) url.searchParams.delete(gone);
  if (save.mode) url.searchParams.set("mode", save.mode);
  url.searchParams.set("world", save.world);
  url.searchParams.set("map", save.urlMap);
  history.replaceState(null, "", url);
  location.reload();
}

/** The base a new game of this world begins with. */
export function newBase(world: WorldId) {
  const crew = new Set(crewOf(world).map(({ id }) => id));
  return newGameMeta(getMeta(), world, {
    crew: id => crew.has(id), weapon: type => weaponInWorld(type, world), map: id => (MAPS[id]?.world ?? world) === world,
  });
}

/** Starts the page anew at the beginning of this world. The saves stay; the game being left is autosaved, as in loadSave. */
export async function startNewGame(world: WorldId, keep: boolean) {
  if (keep) await autosave(world).catch(error => console.warn("[saves] autosave failed:", error));
  leaveForNew(newBase(world));
  const url = new URL(location.href);
  for (const gone of ["map", "seed", "edit", "mode", "editor"]) url.searchParams.delete(gone);
  url.searchParams.set("world", world);
  history.replaceState(null, "", url);
  location.reload();
}

/** A run that has ended is not to be gone back to: its autosaves go. */
export async function dropAutosaves(world: WorldId) {
  for (const save of await saveStore.all()) if (save.kind === "auto" && save.world === world) await saveStore.remove(save.id);
  await refresh();
}

/** Whether this world has been played before now, saved or not (a page left before the first save). A story that has only
 *  been set up, as every page does, is not yet played. */
export const hasProgress = (world: WorldId): boolean => !!getMeta().storyStates?.[world]?.once.length || !!getMeta().inventory;

const opened = Date.now();
/** The save a play now going on goes back to: its own last one, else the one it was started from, else the newest. */
export const lastSaveOf = (list: readonly SaveGame[], world: WorldId): SaveGame | undefined => {
  const ours = list.filter(save => save.world === world);
  return ours.find(save => save.at >= opened) ?? ours.find(save => save.id === bootSave?.id) ?? ours[0];
};
/** The newest from before this page. */
export const earlierSaveOf = (list: readonly SaveGame[], world: WorldId): SaveGame | undefined =>
  list.find(save => save.world === world && save.at < opened);
