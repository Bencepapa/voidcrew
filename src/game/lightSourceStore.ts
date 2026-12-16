// The run's live burn for the party's light source: ticks the inventory's
// light slot on the game clock (so a pause or bullet time stops it) and writes
// the remaining fuel back about once a second (or at a burnout), not every
// frame. The rules are in lightSource.ts.

import { gameClock } from "./clock";
import { changeInventory, getInventory } from "./inventoryStore";
import { activeLight, burnLight, type ActiveLight } from "./lightSource";

let pendingMs = 0;
let lastNow = gameClock.now();

export function tickLightSource(enabled: boolean): void {
  const now = gameClock.now();
  const dt = Math.max(0, Math.min(now - lastNow, 5000));
  lastNow = now;
  if (!enabled || dt <= 0) {
    if (!enabled && pendingMs > 0) flush();
    return;
  }
  const active = activeLight(getInventory());
  if (!active) {
    pendingMs = 0;
    return;
  }
  pendingMs += dt;
  if (pendingMs >= 1000 || pendingMs >= active.remainingMs) flush();
}

function flush(): void {
  const ms = pendingMs;
  pendingMs = 0;
  if (ms <= 0) return;
  const result = burnLight(getInventory(), ms);
  if (result.changed) changeInventory(() => result.inv);
}

// what the viewport renders now (the store commits the fuel only about once a second)
export const activeLightNow = (): ActiveLight | null => activeLight(getInventory());
