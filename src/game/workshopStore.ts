// The workshop's live state (see workshop.ts), kept in the save, and which mortars work here. For now the
// only way to a mortar is the debug switch (Debug → "Mortars without a shop": all three, gold); the alchemist's
// shop and your own lab will set the tier when they come.
import { useSyncExternalStore } from "react";
import { allToMortars, craft, fromMortar, parseWorkshop, toMortar, type Rarity, type Workshop, type WorkshopFailure } from "./workshop";
import { changeInventory, getInventory } from "./inventoryStore";
import { getMeta, saveWorkshop } from "./meta";
import type { Inventory } from "./inventory";

const DEBUG_KEY = "voidcrew-debug-mortars";
const readDebug = () => {
  try {
    return localStorage.getItem(DEBUG_KEY) === "1";
  } catch {
    return false;
  }
};

let state = { ws: parseWorkshop(getMeta().workshop), debugMortars: typeof localStorage !== "undefined" && readDebug() };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useWorkshop = () => useSyncExternalStore(subscribe, () => state);
// the best mortar at hand: 0 none, 1 bronze, 2 silver, 3 gold
export const mortarTier = () => (state.debugMortars ? 3 : 0);

export function setDebugMortars(on: boolean) {
  try {
    localStorage.setItem(DEBUG_KEY, on ? "1" : "0");
  } catch {
    // (no storage: for this page only)
  }
  state = { ...state, debugMortars: on };
  emit();
}

function apply(r: { ok: true; inv?: Inventory; ws: Workshop } | { ok: false; reason: WorkshopFailure }): WorkshopFailure | null {
  if (!r.ok) return r.reason;
  if (r.inv) {
    const inv = r.inv;
    changeInventory(() => inv);
  }
  state = { ...state, ws: r.ws };
  saveWorkshop(r.ws);
  emit();
  return null;
}

export const loadMortar = (pouchIndex: number, whole: boolean) => apply(toMortar(getInventory(), state.ws, pouchIndex, whole, mortarTier()));
export const loadAll = () => apply({ ok: true, ...allToMortars(getInventory(), state.ws, mortarTier()) });
export const unloadMortar = (rarity: Rarity, index: number) => apply(fromMortar(getInventory(), state.ws, rarity, index));
export const craftComponent = (rarity: Rarity) => apply(craft(state.ws, rarity, mortarTier()));
