// The run's live burn for the party's light source: ticks the inventory's
// light slot on the game clock (so a pause or bullet time stops it) and writes
// the remaining fuel back about once a second (or at a burnout), not every
// frame. The light spell overrides the light slot while it is active: its own
// time runs on the game clock and the slot does not burn meanwhile. The rules
// are in lightSource.ts.

import { useSyncExternalStore } from "react";
import { gameClock } from "./clock";
import { changeInventory, getInventory } from "./inventoryStore";
import { activeLight, burnLight, type ActiveLight } from "./lightSource";
import { lightSettingsVersion, subscribeLightSettings } from "./lightSourceConfig";

interface SpellLightState {
  spellId: string;
  until: number;
  durationMs: number;
}

export interface ActiveSpellLight {
  spellId: string;
  remainingMs: number;
  durationMs: number;
}

let pendingMs = 0;
let lastNow = gameClock.now();
let spell: SpellLightState | null = null;
let lastSpellSecond = -1;
let spellVersion = 0;
const spellListeners = new Set<() => void>();

function bumpSpell(): void {
  spellVersion++;
  for (const listener of spellListeners) listener();
}

const subscribeSpell = (listener: () => void) => {
  spellListeners.add(listener);
  return () => void spellListeners.delete(listener);
};

// A light spell cast: it runs for durationMs of game time; a re-cast refreshes it.
export function startLightSpell(spellId: string, now: number, durationMs: number): void {
  if (durationMs <= 0) return;
  pendingMs = 0;
  spell = { spellId, until: now + durationMs, durationMs };
  lastSpellSecond = Math.ceil(durationMs / 1000);
  bumpSpell();
}

// a new run: the active spell ends
export function clearLightSpell(): void {
  if (!spell) return;
  spell = null;
  lastSpellSecond = -1;
  bumpSpell();
}

export function lightSpellRemainingAt(now = gameClock.now()): number {
  return spell ? Math.max(0, spell.until - now) : 0;
}

export function activeSpellLightAt(now = gameClock.now()): ActiveSpellLight | null {
  if (!spell) return null;
  const remainingMs = Math.max(0, spell.until - now);
  if (remainingMs <= 0) return null;
  return { spellId: spell.spellId, remainingMs, durationMs: spell.durationMs };
}

// the HUD's view: re-renders about once a second while the spell runs, and at its end
export function useLightSpell(): ActiveSpellLight | null {
  useSyncExternalStore(subscribeSpell, () => spellVersion, () => spellVersion);
  return activeSpellLightAt(gameClock.now());
}

// re-renders a HUD component when the light source settings arrive or change
export const useLightSourceSettingsVersion = (): number =>
  useSyncExternalStore(subscribeLightSettings, lightSettingsVersion, lightSettingsVersion);

function tickSpellClock(now: number): void {
  if (!spell) return;
  const remaining = spell.until - now;
  if (remaining <= 0) {
    spell = null;
    lastSpellSecond = -1;
    bumpSpell();
    return;
  }
  const second = Math.ceil(remaining / 1000);
  if (second !== lastSpellSecond) {
    lastSpellSecond = second;
    bumpSpell();
  }
}

export function tickLightSource(enabled: boolean): void {
  const now = gameClock.now();
  const dt = Math.max(0, Math.min(now - lastNow, 5000));
  lastNow = now;
  tickSpellClock(now);
  // the spell's time runs even while L has the portable light out; it overrides
  // the light slot, so a torch or candle does not burn meanwhile
  if (lightSpellRemainingAt(now) > 0) {
    pendingMs = 0;
    return;
  }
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
export const activeLightNow = (): ActiveLight | null => {
  const now = gameClock.now();
  return activeLight(getInventory(), lightSpellRemainingAt(now));
};
