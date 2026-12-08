// The workshop (variant A, concept/fantasy-ui-plan.md): three mortars, one for each rarity of ingredient
// (see ingredients.ts). Ingredients go from the pouch into the mortar of their rarity (a portion - `per`
// pieces - or the whole stack), at most four kinds in one; a mortar with enough units (NEED) grinds them into
// one spell component of its rarity. Which mortars work is the tier: 1 bronze (common only), 2 silver,
// 3 gold (all three) - the alchemist's and your own lab's are gold.
import { addToPouch, pouchOf, type Inventory, type Slot } from "./inventory";
import { INGREDIENTS } from "./ingredients";

export type Rarity = 1 | 2 | 3;
export const RARITIES: Rarity[] = [1, 2, 3];
// the units a component of each rarity takes
export const NEED: Record<Rarity, number> = { 1: 3, 2: 5, 3: 10 };
export const MORTAR_SLOTS = 4;

export interface Workshop {
  // what lies in each mortar
  loads: Record<Rarity, Slot[]>;
  // the finished components of each rarity
  components: Record<Rarity, number>;
}

export const emptyWorkshop = (): Workshop => ({ loads: { 1: [], 2: [], 3: [] }, components: { 1: 0, 2: 0, 3: 0 } });

const perOf = (item: string) => Math.max(1, INGREDIENTS[item]?.per ?? 1);
// the whole units in a mortar (the leftover pieces of a kind count for nothing yet)
export const unitsOf = (load: readonly Slot[]): number => load.reduce((sum, s) => sum + Math.floor(s.qty / perOf(s.item)), 0);

export type WorkshopFailure = "empty" | "tier" | "full" | "pouch" | "units";
type Result = { ok: true; inv: Inventory; ws: Workshop } | { ok: false; reason: WorkshopFailure };

// Pouch place `index` into its mortar: one portion, or (`whole`) the stack.
export function toMortar(inv: Inventory, ws: Workshop, index: number, whole: boolean, tier: number): Result {
  const pouch = pouchOf(inv);
  const s = pouch[index];
  const ing = s ? INGREDIENTS[s.item] : undefined;
  if (!s || !ing) return { ok: false, reason: "empty" };
  if (ing.rarity > tier) return { ok: false, reason: "tier" };
  const n = whole ? s.qty : Math.min(ing.per, s.qty);
  const load = ws.loads[ing.rarity];
  const at = load.findIndex((l) => l.item === s.item);
  if (at < 0 && load.length >= MORTAR_SLOTS) return { ok: false, reason: "full" };
  const nextLoad = at < 0 ? [...load, { item: s.item, qty: n }] : load.map((l, i) => (i === at ? { ...l, qty: l.qty + n } : l));
  const nextPouch = pouch.slice();
  nextPouch[index] = s.qty > n ? { ...s, qty: s.qty - n } : null;
  return { ok: true, inv: { ...inv, pouch: nextPouch }, ws: { ...ws, loads: { ...ws.loads, [ing.rarity]: nextLoad } } };
}

// Everything in the pouch that a working mortar takes, whole stacks (what does not fit stays).
export function allToMortars(inv: Inventory, ws: Workshop, tier: number): { inv: Inventory; ws: Workshop } {
  let cur = { inv, ws };
  pouchOf(inv).forEach((_, i) => {
    const r = toMortar(cur.inv, cur.ws, i, true, tier);
    if (r.ok) cur = { inv: r.inv, ws: r.ws };
  });
  return cur;
}

// A mortar's stack back into the pouch (past its usual most: it was the party's already).
export function fromMortar(inv: Inventory, ws: Workshop, rarity: Rarity, index: number): Result {
  const s = ws.loads[rarity][index];
  if (!s) return { ok: false, reason: "empty" };
  const back = addToPouch(inv, s.item, s.qty, Number.MAX_SAFE_INTEGER);
  if (back.refused > 0) return { ok: false, reason: "pouch" };
  return { ok: true, inv: back.inv, ws: { ...ws, loads: { ...ws.loads, [rarity]: ws.loads[rarity].filter((_, i) => i !== index) } } };
}

// One component of a rarity, from NEED units of its mortar (taken in the mortar's order).
export function craft(ws: Workshop, rarity: Rarity, tier: number): { ok: true; ws: Workshop } | { ok: false; reason: WorkshopFailure } {
  if (rarity > tier) return { ok: false, reason: "tier" };
  const load = ws.loads[rarity];
  if (unitsOf(load) < NEED[rarity]) return { ok: false, reason: "units" };
  let need = NEED[rarity];
  const left = load.map((s) => {
    const per = perOf(s.item);
    const take = Math.min(Math.floor(s.qty / per), need);
    need -= take;
    return { ...s, qty: s.qty - take * per };
  });
  return {
    ok: true,
    ws: { loads: { ...ws.loads, [rarity]: left.filter((s) => s.qty > 0) }, components: { ...ws.components, [rarity]: ws.components[rarity] + 1 } },
  };
}

// A workshop read back from a save (anything wrong in it is dropped).
export function parseWorkshop(raw: unknown): Workshop {
  const ws = emptyWorkshop();
  if (!raw || typeof raw !== "object") return ws;
  const r = raw as { loads?: Record<string, unknown>; components?: Record<string, unknown> };
  for (const rarity of RARITIES) {
    const load = r.loads?.[rarity];
    if (Array.isArray(load)) {
      ws.loads[rarity] = load
        .filter((s): s is Slot => !!s && typeof s.item === "string" && INGREDIENTS[s.item]?.rarity === rarity && typeof s.qty === "number" && s.qty >= 1)
        .slice(0, MORTAR_SLOTS)
        .map((s) => ({ item: s.item, qty: Math.floor(s.qty) }));
    }
    const n = r.components?.[rarity];
    if (typeof n === "number" && n >= 0) ws.components[rarity] = Math.floor(n);
  }
  return ws;
}
