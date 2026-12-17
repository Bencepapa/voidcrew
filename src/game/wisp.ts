// Will-o'-the-wisps (lidércfény): harmless glowing creatures that can be caught (see useGameState and
// actorRendering). The pure rules here: what catching one puts in the party's pack or pouch, and the
// small blue light a wisp and its bottle give.

import { INGREDIENTS } from "./ingredients";
import { addToPouch, type Inventory } from "./inventory";

export const EMPTY_BOTTLE = "empty_bottle";
export const WISP_BOTTLE = "wisp_bottle";
export const WISP_SPARK = "wisp_spark";

// the wisp's glow (the world light in lightPool.ts and the bottled light in lightSource.ts)
export const WISP_COLOR = "#93d2ff";
export const WISP_LIGHT_RANGE = 2.4;
export const WISP_LIGHT_INTENSITY = 1.1;

// the wisp's own light barely pulses: a gentle breathing, never a flicker
export const wispLightPulse = (nowMs: number, seed = 0): number => 1 + 0.09 * Math.sin(nowMs / 820 + seed);

export type CatchWispResult =
  | { ok: true; inv: Inventory; got: "bottle" | "spark" }
  | { ok: false; reason: "pouch" };

// Catching a wisp: with an empty bottle in the backpack, one bottle becomes a bottled wisp (the light
// slot's blue source); without one, the wisp leaves a wisp spark in the ingredient pouch. A full pouch
// refuses it (the wisp stays free to catch once there is room).
export function catchWisp(inv: Inventory): CatchWispResult {
  const index = inv.pack.findIndex((slot) => slot?.item === EMPTY_BOTTLE && slot.qty > 0);
  if (index >= 0) {
    const pack = inv.pack.slice();
    pack[index] = { item: WISP_BOTTLE, qty: 1 };
    return { ok: true, inv: { ...inv, pack }, got: "bottle" };
  }
  const max = INGREDIENTS[WISP_SPARK]?.max ?? 20;
  const added = addToPouch(inv, WISP_SPARK, 1, max);
  if (added.added <= 0) return { ok: false, reason: "pouch" };
  return { ok: true, inv: added.inv, got: "spark" };
}
