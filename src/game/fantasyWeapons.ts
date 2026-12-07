// Void Fantasy's weapons, from the design sheet "Táblázatok" (Fegyverek): name, kind, weight, size, damage
// dice, hands, the ability it uses and its minimum, and its chance-based effect. Only the basics are wired in
// for now: damage (the dice x DICE_SCALE, so they match the enemies' hit points), reach, cooldown (heavier is
// slower), two hands, and the icon (public/item-icons/<id>.webp, from concept/item-art). The ability,
// minimum and effects are kept as data for the later stats system.
import type { WeaponType } from "./weapons";

export type FantasyKind = "dagger" | "sword" | "hammer" | "axe" | "spear" | "sling" | "bow";
export interface FantasySheet {
  hu: string;
  kind: FantasyKind;
  weight: number;
  size: "small" | "medium" | "large";
  dice: [number, number];
  bonus: number;
  damageType: "slash" | "pierce" | "blunt";
  ability: "dex" | "str";
  minAbility: number;
  effects: { chance: number; effect: "bleed" | "poison" | "paralyse" | "slow" | "double" | "burn" }[];
  note?: string;
}

// the dice times this: the sheet's 1-6 is 3-18 here (the old throwing spear was 8-13)
export const DICE_SCALE = 3;

type Row = [id: string, name: string, hu: string, kind: FantasyKind, weight: number, size: "s" | "m" | "l", dice: string,
  bonus: number, dmg: "slash" | "pierce" | "blunt", hands: 1 | 2, ability: "dex" | "str", min: number, reach: number,
  effects?: FantasySheet["effects"], note?: string];

// reach (cells): daggers, short blades, clubs, axes 1; long swords, two-handers, polearms 2; thrown 4;
// slings 5; bows and crossbows 6-10
const ROWS: Row[] = [
  ["csontkes", "Bone knife", "Csontkés", "dagger", 1, "s", "1-2", 0, "slash", 1, "dex", 5, 1],
  ["kes", "Knife", "Kés", "dagger", 2, "s", "1-3", 0, "slash", 1, "dex", 5, 1, [{ chance: 10, effect: "bleed" }]],
  ["vadaszkes", "Hunting knife", "Vadászkés", "dagger", 3, "s", "1-4", 1, "slash", 1, "dex", 6, 1, [{ chance: 20, effect: "bleed" }]],
  ["tor", "Dagger", "Tőr", "dagger", 3, "s", "1-4", 0, "slash", 1, "dex", 6, 1, [{ chance: 15, effect: "bleed" }]],
  ["dobotor", "Throwing dagger", "Dobótőr", "dagger", 2, "s", "1-4", 0, "pierce", 1, "dex", 6, 4],
  ["aldozotor", "Sacrificial dagger", "Áldozótőr", "dagger", 3, "s", "1-4", 0, "pierce", 1, "dex", 6, 1, [{ chance: 10, effect: "bleed" }]],
  ["hullamostor", "Wavy dagger", "Hullámos tőr", "dagger", 3, "s", "1-4", 0, "pierce", 1, "dex", 6, 1, [{ chance: 20, effect: "bleed" }]],
  ["meregfog", "Venom fang", "Méregfog", "dagger", 3, "s", "1-3", 0, "pierce", 1, "dex", 7, 1, [{ chance: 40, effect: "poison" }]],
  ["rovidkard", "Short sword", "Rövidkard", "sword", 5, "m", "1-6", 0, "slash", 1, "str", 8, 1],
  ["hosszukard", "Long sword", "Hosszúkard", "sword", 6, "l", "1-8", 0, "slash", 1, "str", 12, 2],
  ["szablya", "Sabre", "Szablya", "sword", 7, "l", "1-8", 0, "slash", 1, "str", 13, 1],
  ["katana", "Katana", "Katana", "sword", 5, "l", "1-8", 0, "slash", 1, "str", 12, 1],
  ["ketkezeskard", "Greatsword", "Kétkezes kard", "sword", 8, "l", "1-10", 0, "slash", 2, "str", 15, 2],
  ["pallos", "Broadsword", "Pallos", "sword", 10, "l", "2-12", 0, "slash", 2, "str", 15, 2],
  ["ezustkard", "Silver sword", "Ezüstkard", "sword", 6, "l", "1-8", 0, "slash", 1, "str", 11, 1, [{ chance: 10, effect: "double" }], "+5 damage against the undead"],
  ["tuzpenge", "Fire blade", "Tűzpenge", "sword", 6, "l", "1-8", 0, "slash", 1, "str", 12, 1, [{ chance: 30, effect: "burn" }]],
  ["szeklab", "Chair leg", "Székláb", "hammer", 3, "m", "1-4", 0, "blunt", 1, "dex", 6, 1],
  ["bot", "Quarterstaff", "Bot", "hammer", 3, "l", "1-6", 0, "blunt", 2, "dex", 10, 2],
  ["husang", "Cudgel", "Husáng", "hammer", 4, "m", "1-6", 0, "blunt", 1, "str", 9, 1, [{ chance: 10, effect: "paralyse" }]],
  ["tuskesbunko", "Spiked club", "Tüskés bunkó", "hammer", 5, "m", "2-6", 0, "blunt", 2, "str", 10, 1, [{ chance: 20, effect: "slow" }]],
  ["buzogany", "Mace", "Buzogány", "hammer", 7, "m", "2-6", 0, "blunt", 1, "str", 12, 1, [{ chance: 20, effect: "paralyse" }]],
  ["szogesbuzogany", "Nailed mace", "Szöges buzogány", "hammer", 8, "m", "2-6", 1, "blunt", 1, "str", 13, 1, [{ chance: 10, effect: "paralyse" }]],
  ["tuskesbuzogany", "Morning star", "Tüskés buzogány", "hammer", 8, "m", "2-8", 2, "blunt", 1, "str", 14, 1, [{ chance: 10, effect: "paralyse" }, { chance: 20, effect: "slow" }]],
  ["lancosbuzogany", "Flail", "Láncos buzogány", "hammer", 8, "m", "2-8", 1, "blunt", 1, "str", 14, 1],
  ["kalapacs", "Hammer", "Kalapács", "hammer", 4, "m", "1-4", 0, "blunt", 1, "str", 7, 1],
  ["kozuzo", "Stone crusher", "Kőzúzó", "hammer", 8, "l", "1-8", 0, "blunt", 2, "str", 13, 1, [{ chance: 30, effect: "paralyse" }, { chance: 10, effect: "slow" }]],
  ["harcikalapacs", "War hammer", "Harci kalapács", "hammer", 8, "l", "2-8", 0, "blunt", 2, "str", 15, 1, [{ chance: 10, effect: "double" }]],
  ["csakany", "Pickaxe", "Csákány", "hammer", 6, "l", "1-6", 0, "blunt", 1, "str", 10, 1],
  ["balta", "Hatchet", "Balta", "axe", 4, "m", "1-4", 0, "slash", 1, "str", 6, 1],
  ["dobobalta", "Throwing axe", "Dobóbalta", "axe", 4, "m", "1-4", 1, "slash", 1, "str", 8, 4],
  ["fejsze", "Woodcutter's axe", "Fejsze", "axe", 5, "m", "1-6", 0, "slash", 1, "str", 7, 1],
  ["hentesbard", "Cleaver", "Hentesbárd", "axe", 3, "s", "1-4", 0, "slash", 1, "str", 5, 1],
  ["csatabard", "Battle axe", "Csatabárd", "axe", 6, "m", "1-8", 0, "slash", 1, "str", 14, 1],
  ["ketfejucsatabard", "Double axe", "Kétfejű csatabárd", "axe", 8, "l", "2-10", 0, "slash", 2, "str", 15, 1],
  ["hohedbard", "Executioner's axe", "Hóhérbárd", "axe", 10, "l", "1-10", 0, "slash", 2, "str", 13, 1],
  ["alabard", "Halberd", "Alabárd", "axe", 11, "l", "2-12", 0, "slash", 2, "str", 15, 2],
  ["sarlo", "Sickle", "Sarló", "axe", 4, "s", "1-4", 0, "slash", 1, "dex", 10, 1],
  ["kasza", "War scythe", "Kasza", "axe", 10, "l", "1-8", 0, "slash", 2, "str", 11, 2, [{ chance: 20, effect: "bleed" }]],
  ["karo", "Stake", "Karó", "spear", 3, "m", "1-4", 0, "pierce", 2, "str", 8, 2],
  ["landzsa", "Spear", "Lándzsa", "spear", 4, "l", "1-6", 0, "pierce", 2, "str", 6, 2],
  ["szigony", "Harpoon", "Szigony", "spear", 7, "l", "1-8", 0, "pierce", 2, "str", 7, 2],
  ["csuzli", "Slingshot", "Csúzli", "sling", 1, "s", "1-2", 0, "blunt", 2, "dex", 9, 5],
  ["parittya", "Sling", "Parittya", "sling", 1, "s", "1-4", 0, "blunt", 2, "dex", 11, 5],
  ["dobonyil", "Dart", "Dobónyíl", "bow", 1, "s", "1-3", 0, "pierce", 1, "dex", 10, 4],
  ["kisij", "Small bow", "Kis íj", "bow", 4, "s", "1-4", 0, "pierce", 2, "dex", 10, 6],
  ["rovidij", "Short bow", "Rövid íj", "bow", 5, "m", "1-5", 0, "pierce", 2, "dex", 10, 7],
  ["hosszuij", "Long bow", "Hosszú íj", "bow", 6, "l", "1-6", 0, "pierce", 2, "dex", 11, 10],
  ["nyilpuska", "Hand crossbow", "Nyílpuska", "bow", 6, "m", "1-6", 0, "pierce", 2, "str", 11, 6],
  ["szamszerij", "Heavy crossbow", "Számszeríj", "bow", 8, "l", "2-8", 0, "pierce", 2, "str", 12, 7],
];

const SIZE = { s: "small", m: "medium", l: "large" } as const;

export const FANTASY_SHEET: Record<string, FantasySheet> = {};
export const FANTASY_WEAPON_TYPES: Record<string, WeaponType> = {};
for (const [id, name, hu, kind, weight, size, dice, bonus, damageType, hands, ability, minAbility, reach, effects = [], note] of ROWS) {
  const [lo, hi] = dice.split("-").map(Number) as [number, number];
  FANTASY_SHEET[id] = { hu, kind, weight, size: SIZE[size], dice: [lo, hi], bonus, damageType, ability, minAbility, effects, note };
  const ranged = reach > 2;
  FANTASY_WEAPON_TYPES[id] = {
    name,
    blurb: `${hu}: ${dice}${bonus ? ` +${bonus}` : ""}, ${weight} kg.${note ? ` ${note}.` : ""}`,
    price: Math.round(10 * (lo + hi + 2 * bonus) + 4 * minAbility),
    kind: "shot",
    amount: [(lo + bonus) * DICE_SCALE, (hi + bonus) * DICE_SCALE],
    // heavier is slower: a 1 kg knife 2.4 s, a 10 kg broadsword 6 s
    cooldownMs: 2000 + 400 * weight,
    range: reach,
    accuracy: ranged ? 0.95 : 0.92,
    falloff: ranged ? 0.05 : 0.04,
    sway: 0.03,
    aimZoom: ranged ? 1.6 : 1,
    twoHanded: hands === 2,
    icon: `item-icons/${id}.webp`,
  };
}
