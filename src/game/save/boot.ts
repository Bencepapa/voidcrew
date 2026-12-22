// Loading a save starts the page anew: the save waits in the tab's session storage, and is taken from there before
// anything reads the base or the clock (meta.ts imports this first). So nothing of the game that was left lives on.
import { gameClock } from "../clock";
import type { Meta } from "../meta";
import { parseSave, type RunSave, type SaveGame } from "./saveFormat";

const PENDING_KEY = "voidcrew-load";
export const META_KEY = "voidcrew-meta-v1";

function take(): SaveGame | null {
  try {
    const text = sessionStorage.getItem(PENDING_KEY);
    if (text === null) return null;
    sessionStorage.removeItem(PENDING_KEY);
    const save = parseSave(JSON.parse(text));
    if (!save) return null;
    localStorage.setItem(META_KEY, JSON.stringify(save.meta));
    gameClock.restore(save.run.now);
    return save;
  } catch {
    // (no storage, or a damaged one: an ordinary start)
    return null;
  }
}

/** The save this page was started from, if any. */
export const bootSave: SaveGame | null = take();

const NEW_KEY = "voidcrew-new";
function takeNew(): boolean {
  try {
    const meta = sessionStorage.getItem(NEW_KEY);
    if (meta === null) return false;
    sessionStorage.removeItem(NEW_KEY);
    localStorage.setItem(META_KEY, meta);
    return true;
  } catch {
    return false;
  }
}
/** Whether this page was started as a new game (from the main menu). */
export const bootNew: boolean = takeNew();

/** Leaves a new game's base for the next start of the page. */
export const leaveForNew = (meta: Meta) => sessionStorage.setItem(NEW_KEY, JSON.stringify(meta));

/** Its run, if the page did open the map it was made on. */
export const bootRun = (map: string): RunSave | null => bootSave?.run.map === map ? bootSave.run : null;

/** Leaves the save for the next start of the page. `meta`: the base it goes on with. */
export function leaveForBoot(save: SaveGame, meta: Meta) {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ ...save, meta }));
}
