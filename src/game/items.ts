// Things to take home from a derelict: salvage, tech, supplies. On a run
// they go into the party's backpack (see inventory.ts; what comes home is
// the haul, how many of each); the base turns them into upgrades and credits.

import { FANTASY_ARMOR_TYPES } from "./fantasyArmor";
import { SHEET_INGREDIENT_TYPES } from "./sheetIngredients";
import type { AttachmentGrip } from "./actorAttachments";

export type ItemCategory = "salvage" | "tech" | "supplies" | "valuables" | "data";
export const ITEM_CATEGORIES = ["salvage", "tech", "supplies", "valuables", "data"] as const;
export const isItemCategory = (value: unknown): value is ItemCategory =>
  ITEM_CATEGORIES.some(category => category === value);

export interface PickupAppearance {
  category: ItemCategory;
  height: number;
  glow: number;
  grip?: AttachmentGrip;
  // the backpack's own picture (a small data: URL), when it should differ from how the thing looks in the world
  icon?: string;
  // what it is worth (credits each); missing: the category's default (see pickupValue.ts)
  value?: number;
}

export const DEFAULT_PICKUP: PickupAppearance = { category: "salvage", height: 0.2, glow: 0 };
export const isSharedPickupId = (id: string) =>
  /^(fantasy|scifi)_item_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);

export interface ItemType {
  name: string;
  category: ItemCategory;
  // Defaults for the built-in pickup image.
  pickup?: Pick<PickupAppearance, "height" | "grip">;
  // what it's worth at the base (credits each)
  value: number;
  // how many fit one backpack cell (see inventory.ts; DEFAULT_STACK if missing)
  stack?: number;
  // holding it takes both hands
  twoHanded?: boolean;
  // what using it from a hand does (see itemUse.ts); without it, it only is
  use?: ItemUse;
  // worn on the crewmate (see GEAR_SLOTS) and/or held (a shield): how many points it takes off every hit
  gear?: GearSlot;
  defense?: number;
  // a portable light source or its fuel (see lightSource.ts)
  light?: LightKind;
}

export type LightKind = "torch" | "lantern" | "candle" | "wisp";

// where armour is worn (the character sheet's equipment boxes)
export const GEAR_SLOTS = ["head", "neck", "body", "gloves", "belt", "ring", "feet"] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];

// Using an item (a click on the hand box that holds it): restores hit points
// and/or energy - to the one holding it ("self") or to the most hurt crewmate
// ("hurt") - and uses one up.
export interface ItemUse {
  hp?: [number, number];
  en?: [number, number];
  oxygen?: boolean;
  target: "self" | "hurt";
}

export const DEFAULT_STACK = 10;

export const ITEM_TYPES: Record<string, ItemType> = {
  scrap: { name: "Scrap metal", category: "salvage", value: 2, stack: 20 },
  wiring: { name: "Wiring", category: "salvage", value: 4, stack: 20 },
  circuit: { name: "Circuit board", category: "tech", value: 12 },
  powercell: { name: "Power cell", category: "tech", value: 18 },
  servo: { name: "Servo motor", category: "tech", value: 25 },
  oxygen_canister: { name: "Oxygen canister", category: "supplies", value: 12, use: { oxygen: true, target: "self" } },
  medkit: { name: "Medkit", category: "supplies", value: 15, use: { hp: [12, 20], target: "hurt" } },
  ammo: { name: "Ammo pack", category: "supplies", value: 8 },
  rations: { name: "Rations", category: "supplies", value: 5, use: { hp: [2, 4], en: [2, 4], target: "self" } },
  credits: { name: "Credit chip", category: "valuables", value: 50 },
  datachip: { name: "Data chip", category: "data", value: 30 },
  // the fantasy world's
  potion_red: { name: "Healing potion", category: "supplies", value: 20, use: { hp: [12, 20], target: "self" } },
  potion_blue: { name: "Mana potion", category: "supplies", value: 24, use: { en: [8, 14], target: "self" } },
  scroll: { name: "Scroll", category: "data", value: 35 },
  purse: { name: "Coin purse", category: "valuables", value: 40 },
  sword: { name: "Sword", category: "salvage", value: 45, stack: 1 },
  skull: { name: "Skull", category: "salvage", value: 6 },
  coins: { name: "Gold coins", category: "valuables", value: 25, stack: 20 },
  dagger: { name: "Dagger", category: "salvage", value: 22, stack: 1 },
  arrows: { name: "Arrows", category: "supplies", value: 8 },
  gem: { name: "Green gem", category: "valuables", value: 60 },
  bracket_fungus: { name: "Bracket fungus", category: "supplies", value: 4 },
  ark_fruit: { name: "Ark fruit", category: "supplies", value: 3 },
  ash_staff: { name: "Ash staff", category: "salvage", value: 12, stack: 1, pickup: { height: 0.55, grip: { u: 0.49, v: 0.50 } } },
  iron_shortsword: { name: "Iron short sword", category: "salvage", value: 35, stack: 1, pickup: { height: 0.34, grip: { u: 0.50, v: 0.16 } } },
  flanged_mace: { name: "Flanged mace", category: "salvage", value: 32, stack: 1, pickup: { height: 0.30, grip: { u: 0.50, v: 0.20 } } },
  travel_hat: { name: "Travel hat", category: "valuables", value: 12, stack: 1, pickup: { height: 0.10, grip: { u: 0.50, v: 0.05 } } },
  cloth_hood: { name: "Cloth hood", category: "valuables", value: 8, stack: 1, pickup: { height: 0.19, grip: { u: 0.50, v: 0.075 } } },
  gilded_crown: { name: "Gilded crown", category: "valuables", value: 75, stack: 1, pickup: { height: 0.10, grip: { u: 0.50, v: 0.055 } } },
  // the portable light sources (see lightSource.ts): the lantern holds a candle, the candle is the lantern's fuel
  torch: { name: "Torch", category: "supplies", value: 8, stack: 1, light: "torch", pickup: { height: 0.32 } },
  lantern: { name: "Lantern", category: "supplies", value: 20, stack: 1, light: "lantern", pickup: { height: 0.26 } },
  candle: { name: "Candle", category: "supplies", value: 3, stack: 10, light: "candle", pickup: { height: 0.14 } },
  // the will-o'-the-wisp's bottle (see wisp.ts): an empty bottle catches one; the bottled wisp is a pale blue light
  empty_bottle: { name: "Empty bottle", category: "supplies", value: 4, stack: 1, pickup: { height: 0.24 } },
  wisp_bottle: { name: "Bottled wisp", category: "supplies", value: 25, stack: 1, light: "wisp", pickup: { height: 0.24 } },
  wisp_spark: { name: "Wisp spark", category: "supplies", value: 12, pickup: { height: 0.16 } },
  // the albino salamander's dropped tail (see salamander.ts): a valuable alchemical ingredient to sell
  salamander_tail: { name: "Albino salamander tail", category: "valuables", value: 90, stack: 1, pickup: { height: 0.16 } },
  // the other ingredients (the pouch, see ingredients.ts)
  ...SHEET_INGREDIENT_TYPES,
  bat_wing: { name: "Bat wing", category: "supplies", value: 4 },
  goblin_ear: { name: "Goblin ear", category: "supplies", value: 4 },
  swamp_petal: { name: "Swamp petal", category: "supplies", value: 2 },
  peat_fungus: { name: "Peat fungus", category: "supplies", value: 3 },
  charcoal: { name: "Charcoal", category: "supplies", value: 2 },
  honeydew: { name: "Honeydew", category: "supplies", value: 6 },
  eyeball: { name: "Eyeball", category: "supplies", value: 7 },
  death_cap: { name: "Death cap", category: "supplies", value: 6 },
  // the ui-concept's generated items (art in public/fantasy-ui, see itemArt.ts): the start kit's grimoire and food
  // armour and shields of the design sheet (see fantasyArmor.ts), then the other worn things
  ...FANTASY_ARMOR_TYPES,
  star_shield: { name: "Star shield", category: "valuables", value: 70, stack: 1, defense: 2 },
  bone_amulet: { name: "Bone amulet", category: "valuables", value: 25, stack: 1, gear: "neck", defense: 1 },
  signet_ring: { name: "Signet ring", category: "valuables", value: 60, stack: 1, gear: "ring", defense: 1 },
  grimoire: { name: "Grimoire", category: "data", value: 120, stack: 1 },
  shovel: { name: "Shovel", category: "salvage", value: 8, stack: 1, pickup: { height: 0.5 } },
  ark_ration: { name: "Fresh ark fruit", category: "supplies", value: 5, use: { hp: [3, 6], en: [1, 3], target: "self" } },
  // tesztsztori: remove together (+ public/textures/item_tesztsztori_*, the copied sprites; see src/story/TESZTSZTORI-REMOVE.md)
  tesztsztori_fagyerc: { name: "Frost ore", category: "salvage", value: 30 },
  tesztsztori_gyuru: { name: "Lana's ring", category: "valuables", value: 60, stack: 1 },
  tesztsztori_runakard: { name: "Runic sword", category: "salvage", value: 120, stack: 1 },
  // (end of tesztsztori)
};

export interface ItemStack {
  item: string;
  count: number;
  // remaining burn time of a dropped light source (see lightSource.ts)
  fuel?: number;
}

// What a container holds when nobody put anything in it by hand: `rolls`
// picks (a few of them may come up empty), each an item by weight, a
// number of it in `count`'s range.
export interface LootTable {
  rolls: [number, number];
  empty: number;
  entries: { item: string; weight: number; count: [number, number] }[];
}

export const LOOT_TABLES: Record<string, LootTable> = {
  crate: {
    rolls: [1, 3],
    empty: 0.12,
    entries: [
      { item: "scrap", weight: 30, count: [2, 6] },
      { item: "wiring", weight: 20, count: [1, 4] },
      { item: "circuit", weight: 12, count: [1, 2] },
      { item: "powercell", weight: 8, count: [1, 2] },
      { item: "servo", weight: 4, count: [1, 1] },
      { item: "ammo", weight: 12, count: [1, 3] },
      { item: "rations", weight: 10, count: [1, 4] },
      { item: "medkit", weight: 5, count: [1, 1] },
      { item: "credits", weight: 3, count: [1, 1] },
      { item: "datachip", weight: 2, count: [1, 1] },
    ],
  },
  // the fantasy world's fallen (the skeleton leaves nothing)
  ogre: {
    rolls: [2, 3],
    empty: 0.1,
    entries: [
      { item: "purse", weight: 24, count: [1, 1] },
      { item: "coins", weight: 24, count: [1, 3] },
      { item: "skull", weight: 16, count: [1, 1] },
      { item: "sword", weight: 14, count: [1, 1] },
      { item: "gem", weight: 12, count: [1, 1] },
      { item: "potion_red", weight: 10, count: [1, 1] },
    ],
  },
  goblin: {
    rolls: [1, 2],
    empty: 0.15,
    entries: [
      { item: "coins", weight: 28, count: [1, 2] },
      { item: "dagger", weight: 22, count: [1, 1] },
      { item: "arrows", weight: 20, count: [1, 3] },
      { item: "purse", weight: 14, count: [1, 1] },
      { item: "skull", weight: 10, count: [1, 1] },
      { item: "potion_red", weight: 6, count: [1, 1] },
    ],
  },
  mage: {
    rolls: [1, 3],
    empty: 0.1,
    entries: [
      { item: "scroll", weight: 28, count: [1, 2] },
      { item: "potion_blue", weight: 26, count: [1, 2] },
      { item: "potion_red", weight: 16, count: [1, 1] },
      { item: "gem", weight: 14, count: [1, 1] },
      { item: "purse", weight: 10, count: [1, 1] },
      { item: "coins", weight: 6, count: [1, 2] },
    ],
  },
  thief: {
    rolls: [2, 3],
    empty: 0.08,
    entries: [
      { item: "purse", weight: 28, count: [1, 2] },
      { item: "coins", weight: 26, count: [1, 3] },
      { item: "dagger", weight: 18, count: [1, 1] },
      { item: "gem", weight: 14, count: [1, 1] },
      { item: "potion_red", weight: 8, count: [1, 1] },
      { item: "arrows", weight: 6, count: [1, 2] },
    ],
  },
  // a combat robot's wreck: parts
  robot: {
    rolls: [1, 3],
    empty: 0.05,
    entries: [
      { item: "scrap", weight: 25, count: [2, 5] },
      { item: "wiring", weight: 20, count: [1, 3] },
      { item: "servo", weight: 20, count: [1, 2] },
      { item: "circuit", weight: 18, count: [1, 2] },
      { item: "powercell", weight: 14, count: [1, 1] },
      { item: "ammo", weight: 8, count: [1, 2] },
    ],
  },
  // a siege drone's: a lot
  tank: {
    rolls: [3, 4],
    empty: 0,
    entries: [
      { item: "scrap", weight: 20, count: [3, 6] },
      { item: "servo", weight: 24, count: [1, 3] },
      { item: "powercell", weight: 20, count: [1, 2] },
      { item: "ammo", weight: 20, count: [2, 4] },
      { item: "circuit", weight: 16, count: [1, 2] },
    ],
  },
  // a cleaning drone's: little
  vacuum: {
    rolls: [1, 2],
    empty: 0.25,
    entries: [
      { item: "scrap", weight: 40, count: [1, 2] },
      { item: "wiring", weight: 30, count: [1, 2] },
      { item: "circuit", weight: 20, count: [1, 1] },
      { item: "powercell", weight: 10, count: [1, 1] },
    ],
  },
  // what's kept behind a lock (on top of the container's own): the good
  // stuff (see shipPlan.ts lockedAway)
  vault: {
    rolls: [2, 4],
    empty: 0,
    entries: [
      { item: "credits", weight: 14, count: [1, 2] },
      { item: "datachip", weight: 12, count: [1, 1] },
      { item: "powercell", weight: 16, count: [1, 2] },
      { item: "servo", weight: 14, count: [1, 2] },
      { item: "circuit", weight: 16, count: [1, 3] },
      { item: "medkit", weight: 12, count: [1, 2] },
      { item: "ammo", weight: 8, count: [2, 3] },
    ],
  },
  medical: {
    rolls: [1, 2],
    empty: 0.2,
    entries: [
      { item: "medkit", weight: 40, count: [1, 2] },
      { item: "rations", weight: 20, count: [1, 3] },
      { item: "circuit", weight: 8, count: [1, 1] },
      { item: "datachip", weight: 4, count: [1, 1] },
    ],
  },
};

// a number 0..1 from a text, the same each time (FNV-1a, then scrambled)
function roll(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

// What the ship boarded does to its loot (see ships.ts): weights on the
// tables' entries by item category, and how much more of each there is.
let lootContext: { bias: Partial<Record<ItemCategory, number>>; scale: number } = { bias: {}, scale: 1 };
export function setLootContext(bias: Partial<Record<ItemCategory, number>>, scale: number) {
  lootContext = { bias, scale };
}

// A container's contents, rolled from its table: the same `key` (seed,
// deck, container) gives the same contents each time (on the same ship).
export function rollLoot(tableId: string, key: string): ItemStack[] {
  const table = LOOT_TABLES[tableId];
  if (!table) return [];
  if (roll(`${key}|empty`) < table.empty) return [];
  const [lo, hi] = table.rolls;
  const rolls = lo + Math.floor(roll(`${key}|rolls`) * (hi - lo + 1));
  const weight = (e: LootTable["entries"][number]) => e.weight * (lootContext.bias[ITEM_TYPES[e.item]?.category] ?? 1);
  const total = table.entries.reduce((sum, e) => sum + weight(e), 0);
  const out = new Map<string, number>();
  for (let r = 0; r < rolls; r++) {
    let pick = roll(`${key}|pick ${r}`) * total;
    const entry = table.entries.find((e) => (pick -= weight(e)) < 0) ?? table.entries[0];
    const [min, max] = entry.count;
    const count = Math.max(1, Math.round((min + Math.floor(roll(`${key}|count ${r}`) * (max - min + 1))) * lootContext.scale));
    out.set(entry.item, (out.get(entry.item) ?? 0) + count);
  }
  return [...out].map(([item, count]) => ({ item, count }));
}

// what stacks are worth at the base (credits)
export function stacksValue(stacks: ItemStack[]): number {
  return stacks.reduce((sum, s) => sum + s.count * (ITEM_TYPES[s.item]?.value ?? 0), 0);
}

// "3 × Scrap metal, 1 × Power cell"
export function stacksText(stacks: ItemStack[]): string {
  return stacks.map((s) => `${s.count} × ${ITEM_TYPES[s.item]?.name ?? s.item}`).join(", ");
}

// Where a loose item lies in its cell (cells from its center): its own
// offset, else a spot of its own scattered around the middle.
export function itemSpot(offset: [number, number] | undefined, index: number): [number, number] {
  if (offset) return offset;
  const a = roll(`spot ${index} a`) * Math.PI * 2;
  const r = 0.12 + roll(`spot ${index} r`) * 0.2;
  return [Math.cos(a) * r, Math.sin(a) * r];
}

// a loot event the view shows (see GameViewport): a container's contents
// spilling out around it, then drawn in to the party's feet
export interface LootSpill {
  id: number;
  // the container's top (x, z in cells; y in wall heights)
  from: { x: number; y: number; z: number };
  // the floor it spills onto (wall heights)
  floorY: number;
  items: ItemStack[];
}
