// Void Fantasy's spells (pure rules; the design: "A Balzaali DC VARÁZSLATRENDSZERE", concept/fantasy-ui-plan.md §4).
// A spell costs mana and, unless it is energy magic, one finished component of the rarity its level asks for
// (levels 1-2 common, 3-4 uncommon, 5-6 rare; see workshop.ts). It is cast from the spell book (not put into a
// hand for now) and then cools down; the stronger, the slower. Balzaali starts knowing the magic missile and
// the light spell.
import type { Weapon } from "./combat";
import type { Rarity } from "./workshop";

export type SpellSchool = "energy" | "fire" | "illusion";

// what a spell does when cast: a fantasy front strike with a weapon (see frontAttack.ts), or a light
// that lights the party's portable light while it lasts (see lightSource.ts)
export type SpellAction =
  | { kind: "strike"; weapon: Weapon; burn?: { chance: number; ticks: number } }
  | { kind: "light" }
  // the most wounded companion's armour grows for a time
  | { kind: "ward"; defense: number; ms: number }
  // the enemy ahead flees, unless it saves (`resist`: the chance)
  | { kind: "fear"; ms: number; range: number; resist: number };

export interface SpellDef {
  id: string;
  // 1..6: the book's page
  level: number;
  school: SpellSchool;
  mana: number;
  cooldownMs: number;
  // who knows it (a crewmate's id)
  caster: string;
  action: SpellAction;
  // its picture: a fantasy-ui art name (see fantasyArt.ts)
  icon: string;
  // the component, when not the school's (see spellComponent)
  component?: Rarity | null;
  // an ingredient from the pouch used up besides
  ingredient?: string;
}

export const SPELLS: Record<string, SpellDef> = {
  magic_missile: {
    id: "magic_missile",
    level: 1,
    school: "energy",
    mana: 10,
    cooldownMs: 3000,
    caster: "balzaali",
    action: { kind: "strike", weapon: { name: "Magic missile", kind: "shot", amount: [5, 9], cooldownMs: 3000, range: 7, accuracy: 0.97, falloff: 0.03, sway: 0.03, aimZoom: 1 } },
    icon: "s9-00",
  },
  magic_light: {
    id: "magic_light",
    level: 1,
    school: "energy",
    mana: 6,
    cooldownMs: 5000,
    caster: "balzaali",
    action: { kind: "light" },
    icon: "s9-13",
  },
  magic_armor: {
    id: "magic_armor", level: 1, school: "energy", mana: 8, cooldownMs: 6000, caster: "balzaali",
    action: { kind: "ward", defense: 3, ms: 30_000 }, component: 1, icon: "s9-05",
  },
  flame_touch: {
    id: "flame_touch", level: 1, school: "fire", mana: 9, cooldownMs: 4000, caster: "balzaali",
    action: { kind: "strike", weapon: { name: "Flame touch", kind: "shot", amount: [2, 8], cooldownMs: 4000, range: 1, accuracy: 0.95, falloff: 0, sway: 0.03, aimZoom: 1 }, burn: { chance: 0.8, ticks: 3 } },
    ingredient: "charcoal", icon: "s9-09",
  },
  fear: {
    id: "fear", level: 2, school: "illusion", mana: 12, cooldownMs: 8000, caster: "balzaali",
    action: { kind: "fear", ms: 18_000, range: 3, resist: 0.4 }, icon: "s9-07",
  },
};

// the spells the party knows (the magic missile and the light spell: Balzaali must learn the rest again)
export const KNOWN_SPELLS: readonly string[] = ["magic_missile", "magic_light", "magic_armor", "flame_touch", "fear"];

export const BOOK_PAGES = 6;
// the component a page's spells use: I-II common, III-IV uncommon, V-VI rare
export const pageRarity = (level: number): Rarity => (level <= 2 ? 1 : level <= 4 ? 2 : 3);
// what a spell uses up besides mana (energy magic: nothing)
export const spellComponent = (spell: SpellDef): Rarity | null => (spell.component !== undefined ? spell.component : spell.school === "energy" ? null : pageRarity(spell.level));

export type CastFailure = "noCaster" | "down" | "mana" | "component" | "ingredient" | "cooldown";

// why the spell can't be cast now (null: it can)
export function castProblem(
  spell: SpellDef,
  s: { caster: { hp: number; en: number } | undefined; components: Record<Rarity, number>; readyAt: number; now: number; ingredients?: number },
): CastFailure | null {
  if (!s.caster) return "noCaster";
  if (s.caster.hp <= 0) return "down";
  if (s.now < s.readyAt) return "cooldown";
  if (s.caster.en < spell.mana) return "mana";
  const component = spellComponent(spell);
  if (component !== null && s.components[component] < 1) return "component";
  if (spell.ingredient && !s.ingredients) return "ingredient";
  return null;
}

// how many more casts the mana and the components allow (Infinity: no limit from that side)
export function castsLeft(spell: SpellDef, en: number, components: Record<Rarity, number>, ingredients = Infinity): number {
  const byMana = spell.mana > 0 ? Math.floor(en / spell.mana) : Infinity;
  const component = spellComponent(spell);
  return Math.min(byMana, component === null ? Infinity : components[component], spell.ingredient ? ingredients : Infinity);
}
