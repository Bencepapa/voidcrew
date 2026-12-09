import { GEAR_SLOTS, ITEM_TYPES } from "./items";
import { gearCrew, handsOf, type Inventory } from "./inventory";
import { isWeaponItem } from "./itemRules";

// A crewmate's defence: what the armour they wear and the shield they hold take off every hit (the design sheet's
// "Védelem bónusz"), and a shield effect on top (see statusEffects.ts).
export function armorOf(inv: Inventory, crew: string, shield = 0): number {
  let total = shield;
  for (const slot of GEAR_SLOTS) {
    const item = handsOf(inv, gearCrew(slot, crew))[0]?.item;
    total += item ? (ITEM_TYPES[item]?.defense ?? 0) : 0;
  }
  // (a shield, or anything else with defence, held in a hand; a two-handed item fills both hands but counts once)
  const [left, right] = handsOf(inv, crew);
  const held = left && right && left.item === right.item && left.uid === right.uid ? [left] : [left, right];
  for (const slot of held) if (slot && !isWeaponItem(slot.item)) total += ITEM_TYPES[slot.item]?.defense ?? 0;
  return total;
}

// a hit's damage after the armour (a hit that did anything still does 1)
export const afterArmor = (damage: number, armor: number): number => (damage <= 0 ? damage : Math.max(1, damage - armor));