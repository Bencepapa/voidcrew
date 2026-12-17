// Void Fantasy's armour and shields, from the design sheet "Táblázatok" (Páncélok). Wired in: where it is worn and
// its "Védelem bónusz" (points off every hit). The material, minimum strength and modifier are kept as data for the
// later stats system. The sheet has no prices: they are made up from the defence and the strength needed.
// Pictures: public/fantasy-ui/item-<id>.webp and textures/item_<id> (made by concept/item-art).
import type { ItemType } from "./items";

type Slot = "head" | "body" | "gloves" | "feet" | "shield";
type Row = [id: string, name: string, hu: string, slot: Slot, defense: number, material: "cloth" | "leather" | "wood" | "metal" | "silver",
  minStrength: number, note?: string];

const ROWS: Row[] = [
  ["spaulders", "Spaulders", "Vállvért", "body", 1, "leather", 5],
  ["leather_armor", "Leather armour", "Bőr páncél", "body", 2, "leather", 6],
  ["hardened_leather_armor", "Hardened leather armour", "Keményített bőrvért", "body", 3, "leather", 6],
  ["studded_leather_armor", "Studded leather armour", "Szegecses bőrpáncél", "body", 3, "leather", 6],
  ["scale_armor", "Scale armour", "Pikkelypáncél", "body", 4, "metal", 7],
  ["bronze_cuirass", "Bronze cuirass", "Bronz vért", "body", 4, "metal", 8],
  ["mail_shirt", "Mail shirt", "Láncing", "body", 5, "metal", 9, "-30% enemy critical hits"],
  ["silver_mail_shirt", "Silver mail shirt", "Ezüst láncing", "body", 5, "silver", 8, "-40% enemy critical hits"],
  ["chain_shirt", "Chain shirt", "Sodronying", "body", 6, "metal", 10, "-50% enemy critical hits"],
  ["breastplate", "Breastplate", "Mellvért", "body", 7, "metal", 11, "-40% enemy critical hits"],
  ["knight_armor", "Knight's armour", "Lovagi páncél", "body", 8, "metal", 13, "-1 agility, -70% enemy critical hits"],
  ["small_wooden_shield", "Small wooden shield", "Kis fapajzs", "shield", 1, "wood", 6],
  ["wooden_shield", "Wooden shield", "Fapajzs", "shield", 1, "wood", 7],
  ["large_wooden_shield", "Large wooden shield", "Nagy fapajzs", "shield", 2, "wood", 8],
  ["studded_wooden_shield", "Studded wooden shield", "Szegecselt fapajzs", "shield", 1, "wood", 8],
  ["round_wooden_shield", "Round wooden shield", "Kerek fapajzs", "shield", 1, "wood", 8],
  ["small_metal_shield", "Small metal shield", "Kis fémpajzs", "shield", 1, "metal", 8],
  ["metal_shield", "Metal shield", "Fémpajzs", "shield", 1, "metal", 9],
  ["round_metal_shield", "Round metal shield", "Kerek fémpajzs", "shield", 1, "metal", 9],
  ["large_metal_shield", "Large metal shield", "Nagy fémpajzs", "shield", 2, "metal", 10],
  ["spiked_metal_shield", "Spiked metal shield", "Tüskés fémpajzs", "shield", 1, "metal", 9, "10% bleeding"],
  ["earflap_cap", "Earflap cap", "Fülvédős sapka", "head", 0, "cloth", 3, "+10% cold resistance"],
  ["leather_helmet", "Leather helmet", "Bőr sisak", "head", 1, "leather", 5],
  ["earflap_leather_helmet", "Earflap leather helmet", "Fülvédős bőrsisak", "head", 1, "leather", 5, "+10% cold resistance"],
  ["bronze_helmet", "Bronze helmet", "Bronz sisak", "head", 2, "metal", 6],
  ["steel_helmet", "Steel helmet", "Acél sisak", "head", 2, "metal", 7],
  ["nasal_helmet", "Nasal helmet", "Orrvédős sisak", "head", 2, "metal", 6],
  ["knight_helmet", "Knight's helmet", "Lovagi sisak", "head", 2, "metal", 8, "-10% enemy critical hits"],
  ["metal_headband", "Metal headband", "Fém homlokpánt", "head", 0, "metal", 2],
  ["leather_bracers", "Leather bracers", "Bőr alkarvédő", "gloves", 1, "leather", 5],
  ["hardened_bracers", "Hardened bracers", "Keményített alkarvédő", "gloves", 1, "leather", 5],
  ["studded_bracers", "Studded bracers", "Szegecses alkarvédő", "gloves", 1, "leather", 6],
  ["bronze_bracers", "Bronze bracers", "Bronz alkarvédő", "gloves", 1, "metal", 7],
  ["silver_bracers", "Silver bracers", "Ezüst alkarvédő", "gloves", 1, "metal", 6],
  ["fingerless_gloves", "Fingerless gloves", "Ujjatlan kesztyű", "gloves", 0, "leather", 2],
  ["leather_gloves", "Leather gloves", "Bőrkesztyű", "gloves", 0, "leather", 2, "+10% cold resistance"],
  ["deerskin_gloves", "Deerskin gloves", "Szarvasbőr kesztyű", "gloves", 0, "leather", 2],
  ["lined_gloves", "Lined gloves", "Bélelt kesztyű", "gloves", 0, "cloth", 2, "+20% cold resistance"],
  ["studded_gloves", "Studded leather gloves", "Szegecselt bőrkesztyű", "gloves", 1, "leather", 3, "20% +1 damage"],
  ["chain_gloves", "Chain gloves", "Lánckesztyű", "gloves", 1, "metal", 6],
  ["plate_gloves", "Plate gloves", "Lemezes fémkesztyű", "gloves", 1, "metal", 7],
  ["gauntlets", "Gauntlets", "Páncélkesztyű", "gloves", 1, "metal", 8],
  ["leather_greaves", "Leather greaves", "Bőr lábszárvédő", "feet", 1, "leather", 5],
  ["hardened_greaves", "Hardened greaves", "Keményített lábszárvédő", "feet", 1, "leather", 5],
  ["studded_greaves", "Studded greaves", "Szegecselt lábszárvédő", "feet", 1, "leather", 5, "20% +1 damage"],
  ["bronze_greaves", "Bronze greaves", "Bronz lábszárvédő", "feet", 2, "metal", 6],
  ["metal_greaves", "Metal greaves", "Fém lábszárvédő", "feet", 2, "metal", 7],
  ["leather_boots", "Leather boots", "Bőrcsizma", "feet", 1, "metal", 3, "+10% cold resistance"],
  ["lined_boots", "Lined leather boots", "Bélelt bőrcsizma", "feet", 1, "metal", 3, "+30% cold resistance"],
  ["ironshod_boots", "Iron-shod boots", "Vasalt bőrcsizma", "feet", 1, "metal", 6, "+5% cold resistance"],
  ["plated_boots", "Plated boots", "Lemezes bőrcsizma", "feet", 2, "metal", 7],
];

// (three were drawn before, under the UI concept's own names)
const ART: Record<string, string> = { steel_helmet: "item-vassisak", chain_shirt: "item-sodronying", leather_boots: "item-borcsizma" };

export const FANTASY_ARMOR_SHEET: Record<string, { hu: string; slot: Slot; material: Row[5]; minStrength: number; note?: string }> = {};
export const FANTASY_ARMOR_TYPES: Record<string, ItemType> = {};
export const FANTASY_ARMOR_ART: Record<string, string> = {};
for (const [id, name, hu, slot, defense, material, minStrength, note] of ROWS) {
  FANTASY_ARMOR_SHEET[id] = { hu, slot, material, minStrength, note };
  FANTASY_ARMOR_TYPES[id] = {
    name,
    category: "valuables",
    value: 10 + 15 * defense + 3 * minStrength,
    stack: 1,
    // (a shield is held in a hand, the rest is worn)
    ...(slot === "shield" ? {} : { gear: slot }),
    ...(defense > 0 ? { defense } : {}),
  };
  FANTASY_ARMOR_ART[id] = ART[id] ?? `item-${id}`;
}
