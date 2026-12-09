// What kind of item a slot holds, for the fantasy slot frame's colour (concept/fantasy-ui-plan.md 4d-2):
// 1 weapon, 2 armour, 3 consumable, 4 quest item, 5 ingredient; 0: no kind (a plain frame).
import { ITEM_TYPES } from "../../game/items";
import { weaponTypeOfItem } from "../../game/itemRules";
import { isIngredient } from "../../game/ingredients";

export type FrameKind = 0 | 1 | 2 | 3 | 4 | 5;

export function itemFrameKind(item: string): FrameKind {
  if (isIngredient(item)) return 5;
  if (weaponTypeOfItem(item) !== null) return 1;
  const type = ITEM_TYPES[item];
  if (!type) return 0;
  if (type.defense !== undefined) return 2;
  if (type.use) return 3;
  if (type.category === "data") return 4;
  return 0;
}

// the backpack's filter bookmarks: which kinds each shows (0: all)
export const BAG_FILTERS = [
  { key: "all", kinds: [] as FrameKind[] },
  { key: "weapon", kinds: [1] as FrameKind[] },
  { key: "armour", kinds: [2] as FrameKind[] },
  { key: "consumable", kinds: [3] as FrameKind[] },
  { key: "quest", kinds: [4] as FrameKind[] },
] as const;
export type BagFilter = (typeof BAG_FILTERS)[number]["key"];

export const matchesFilter = (filter: BagFilter, item: string): boolean => {
  const kinds = BAG_FILTERS.find((f) => f.key === filter)?.kinds ?? [];
  return kinds.length === 0 || kinds.includes(itemFrameKind(item));
};
