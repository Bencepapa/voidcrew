// The design sheet's ingredients ("Táblázatok", Komponens Összetevők) the game did not have yet. Rows:
// [id, name, rarity (the sheet's level), per (pieces for one unit in a mortar), max, value].
// Where the sheet gives no number: per 3, max 20; its 0 ("not ground for a component") is 1 here.
// Differences from the sheet: concept/sheet-deviations.md
import type { ItemType } from "./items";
import type { Ingredient } from "./ingredients";

type Row = [string, string, 1 | 2 | 3, number, number, number];

const ROWS: Row[] = [
  ["dream_petal", "Dream petal", 1, 5, 20, 3],
  ["whisper_grass", "Whisper grass", 1, 5, 20, 3],
  ["blood_bracket", "Blood-spotted bracket", 1, 1, 5, 6],
  ["blue_flame_flower", "Blue flame flower", 2, 3, 20, 8],
  ["witch_hat", "Witch's hat", 2, 3, 10, 8],
  ["dragon_thorn", "Dragon thorn", 2, 3, 20, 8],
  ["spotted_mallow", "Spotted mallow", 1, 3, 20, 3],
  ["grave_bell", "Grave bell", 1, 3, 20, 6],
  ["mourning_chalice", "Mourning chalice", 1, 3, 20, 3],
  ["grave_moss", "Grave moss", 1, 3, 20, 3],
  ["ghost_mushroom", "Ghost mushroom", 2, 3, 20, 8],
  ["grave_soil", "Grave soil", 1, 1, 20, 2],
  ["dead_ashes", "Ashes of the dead", 1, 10, 20, 2],
  ["dead_bones", "Bones of the dead", 1, 1, 10, 2],
  ["bone_dust", "Bone dust", 1, 5, 20, 3],
  ["rock_crystal", "Rock crystal", 1, 3, 12, 10],
  ["rat_tail", "Rat tail", 1, 10, 20, 2],
  ["wolf_fang", "Wolf fang", 1, 10, 20, 3],
  ["snake_skin", "Snake skin", 1, 1, 5, 5],
  ["raven_feather", "Raven feather", 1, 5, 20, 3],
  ["scorpion_sting", "Scorpion sting", 1, 3, 20, 6],
  ["lizard_tail", "Lizard tail", 1, 5, 20, 3],
  ["orc_tusk", "Orc tusk", 1, 5, 20, 6],
];

export const SHEET_INGREDIENTS: Record<string, Ingredient> = {};
export const SHEET_INGREDIENT_TYPES: Record<string, ItemType> = {
  // edible, and not good for a component: told apart from the blood-spotted one only by its spots
  rusty_bracket: { name: "Rusty bracket", category: "supplies", value: 2 },
};
for (const [id, name, rarity, per, max, value] of ROWS) {
  SHEET_INGREDIENTS[id] = { rarity, per, max, icon: `item-${id}` };
  SHEET_INGREDIENT_TYPES[id] = { name, category: "supplies", value };
}
