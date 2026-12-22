// A map opened by name (from the editor, the menu's map list or a link), not come to by playing. While an editor wanders
// about in it (playMode.ts), its arrival scene waits: the Play button starts it. A new game, a journey and a player's
// own page are never held. Pure code.
let direct: string | undefined;
let held: string | undefined;

/** This map is being opened by name. */
export const openDirectly = (id: string) => { direct = id; };

/** The party is on this map: whether the story may hear of it now. */
export function mapArrived(id: string, playing: boolean): boolean {
  held = direct === id && !playing ? id : undefined;
  direct = undefined;
  return held === undefined;
}

/** Play was pressed on this map: whether its arrival had been waiting for it. */
export function takeHeldArrival(id: string): boolean {
  if (held !== id) return false;
  held = undefined;
  return true;
}
