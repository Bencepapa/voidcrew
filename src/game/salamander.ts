// Albino salamanders (albínó szalamandra): harmless ground-dwelling ambient creatures that can be
// caught (see useGameState). The pure rule here: catching one drops its tail into the party's
// backpack (the salamander itself slips away).

import type { Inventory } from "./inventory";

export const SALAMANDER_TAIL = "salamander_tail";

export type CatchSalamanderResult =
  | { ok: true; inv: Inventory }
  | { ok: false; reason: "pack" };

// Catching a salamander: it leaves its tail in the first free backpack cell. A full backpack
// refuses the tail (the salamander stays free to catch once there is room).
export function catchSalamander(inv: Inventory): CatchSalamanderResult {
  const index = inv.pack.findIndex((slot) => slot === null);
  if (index < 0) return { ok: false, reason: "pack" };
  const pack = inv.pack.slice();
  pack[index] = { item: SALAMANDER_TAIL, qty: 1 };
  return { ok: true, inv: { ...inv, pack } };
}
