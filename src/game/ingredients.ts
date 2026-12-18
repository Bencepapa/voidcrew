// The ingredients (Void Fantasy): what the pouch holds and the mortars grind into spell components
// (concept/fantasy-ui-plan.md, the workshop). Rarity 1 common, 2 uncommon, 3 rare; `per`: how many pieces make
// one unit in a mortar; `max`: the most of it the pouch keeps. The items themselves are in items.ts.

import { SHEET_INGREDIENTS } from "./sheetIngredients";

export interface Ingredient {
  rarity: 1 | 2 | 3;
  per: number;
  max: number;
  // the picture (public/fantasy-ui/<icon>.webp)
  icon: string;
}

export const INGREDIENTS: Readonly<Record<string, Ingredient>> = {
  ...SHEET_INGREDIENTS,
  bat_wing: { rarity: 1, per: 1, max: 10, icon: "item-denevszarny" },
  goblin_ear: { rarity: 1, per: 1, max: 10, icon: "item-goblinful" },
  swamp_petal: { rarity: 1, per: 3, max: 20, icon: "item-mocsarszirom" },
  peat_fungus: { rarity: 1, per: 1, max: 20, icon: "item-tozeggomba" },
  ark_fruit: { rarity: 1, per: 2, max: 20, icon: "item-arkgyumolcs" },
  charcoal: { rarity: 1, per: 1, max: 20, icon: "item-szen" },
  honeydew: { rarity: 2, per: 1, max: 20, icon: "item-mezharmat" },
  eyeball: { rarity: 2, per: 1, max: 20, icon: "item-szemgolyo" },
  death_cap: { rarity: 2, per: 1, max: 20, icon: "item-galoca" },
  bracket_fungus: { rarity: 3, per: 1, max: 20, icon: "item-taplogomba" },
  wisp_spark: { rarity: 2, per: 1, max: 20, icon: "item-wispspark" },
};

export const isIngredient = (item: string): boolean => item in INGREDIENTS;
export const ingredientMax = (item: string): number | undefined => INGREDIENTS[item]?.max;
