// The crew's stats as the story sees them, and the one dice formula `@roll` uses. Pure code.
// The game's crewmates carry only hp/maxHp and en/maxEn (see types.ts), so the story's stats are HP and EN;
// MP/MANA/ENERGY are accepted as names for EN. No external ruleset is bundled in this repo, so the check is
// d20 + floor(stat / 5) >= target (documented in src/story/README.md).
import type { Crewmate } from "../types";

export const STORY_STATS = ["HP", "EN"] as const;
export type StoryStat = (typeof STORY_STATS)[number];

const ALIASES: Record<string, StoryStat> = {
  HP: "HP",
  HEALTH: "HP",
  EN: "EN",
  MP: "EN",
  MANA: "EN",
  ENERGY: "EN",
};

/** A written stat name in its canonical form, or undefined when the crew has no such stat. */
export function normalizeStat(name: string): StoryStat | undefined {
  return ALIASES[name.trim().toUpperCase()];
}

export type StatCarrier = Pick<Crewmate, "hp" | "maxHp" | "en" | "maxEn">;

export const statValue = (crew: StatCarrier, stat: StoryStat): number => (stat === "HP" ? crew.hp : crew.en);
export const statMax = (crew: StatCarrier, stat: StoryStat): number => (stat === "HP" ? crew.maxHp : crew.maxEn);

const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));

/** The crewmate with `delta` applied, kept between 0 and its maximum. A negative HP change can down them (0). */
export function applyStatDelta(crew: Crewmate, stat: StoryStat, delta: number): Crewmate {
  return stat === "HP"
    ? { ...crew, hp: clamp(crew.hp + delta, 0, crew.maxHp) }
    : { ...crew, en: clamp(crew.en + delta, 0, crew.maxEn) };
}

export const STAT_MODIFIER_DIVISOR = 5;

/** The stat's modifier: floor(value / 5). The one place a value becomes a bonus. */
export const statModifier = (value: number): number => Math.floor(value / STAT_MODIFIER_DIVISOR);

/** A d20 from an injectable source: 1..20, never outside it even if the source is. */
export const rollD20 = (rng: () => number): number => clamp(1 + Math.floor(rng() * 20), 1, 20);

/** The check: d20 + stat modifier >= target. Pure, so tests and the preview share the engine's rule. */
export const resolveCheck = (roll: number, stat: number, target: number): boolean => roll + statModifier(stat) >= target;
