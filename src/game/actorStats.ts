// What the Asset Manager can set of how an NPC behaves and fights (shared definitions and built-in appearances
// alike): a behaviour - a sort of creature, or copied from one of the code's NPCs -, then single values over it. Everything missing stays as
// the NPC had it. This half only reads (pure, for the definition readers); actorStatsApply.ts puts it on a type. No ruleset here: these are the ActorType values the game already uses.
import type { Faction } from "./actors";
import { FANTASY_BEHAVIOURS } from "./fantasyBehaviours";
import type { LootTable } from "./items";

// in the order they are offered: the fantasy sorts (fantasyBehaviours.ts), then the code's own NPCs of each world
export const FANTASY_SORTS = ["beast", "packBeast", "vermin", "flyer", "human", "goblin", "undead"] as const satisfies readonly (keyof typeof FANTASY_BEHAVIOURS)[];
export const FANTASY_NPCS = ["ogre1", "goblin1", "goblin2", "wolf1", "skeleton1", "thief1", "mage1", "necromancer1", "smith1", "raven", "butterfly"] as const;
export const SCIFI_NPCS = ["robot1", "robot2", "turret1", "vacuum1", "alien1", "alien2", "zombie1", "survivor1"] as const;
export const ACTOR_BEHAVIOURS = [...FANTASY_SORTS, ...FANTASY_NPCS, ...SCIFI_NPCS] as const;
export type ActorBehaviour = typeof ACTOR_BEHAVIOURS[number];
export const ACTOR_FACTIONS: Faction[] = ["robot", "alien", "infected", "survivor"];

export interface ActorStats {
  behaviour?: string;
  faction?: Faction;
  // it attacks every other kind of NPC too, not just its faction's foes
  attacksAll?: boolean;
  melee?: boolean;
  hp?: number;
  damage?: [number, number];
  attackRange?: number;
  attackCooldownMs?: number;
  accuracy?: number;
  falloff?: number;
  sight?: number;
  hearing?: number;
  moveMs?: number;
  // what its body gives when searched: a loot table's id, "none", or its own table
  loot?: string | LootTable;
}

export const ACTOR_NUMBER_STATS = {
  hp: { min: 1, max: 9999, step: 1 },
  attackRange: { min: 0, max: 30, step: 1 },
  attackCooldownMs: { min: 100, max: 600000, step: 100 },
  accuracy: { min: 0, max: 1, step: 0.05 },
  falloff: { min: 0, max: 1, step: 0.01 },
  sight: { min: 0, max: 30, step: 1 },
  hearing: { min: 0, max: 30, step: 1 },
  moveMs: { min: 100, max: 10000, step: 50 },
} as const;
export type ActorNumberStat = keyof typeof ACTOR_NUMBER_STATS;
export const ACTOR_DAMAGE_MAX = 999;
export const LOOT_ENTRIES_MAX = 20;

const number = (n: unknown, min: number, max: number): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
const range = (value: unknown, min: number, max: number): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every(n => number(n, min, max) && Number.isInteger(n)) && value[0] <= value[1];

function readLootTable(raw: unknown): LootTable | undefined {
  const table = raw as Partial<LootTable> | null;
  if (!table || typeof table !== "object" || !range(table.rolls, 0, 20) || !number(table.empty, 0, 1) ||
      !Array.isArray(table.entries) || !table.entries.length || table.entries.length > LOOT_ENTRIES_MAX) return;
  const valid = table.entries.every(entry => entry && typeof entry.item === "string" && entry.item.length <= 100 &&
    number(entry.weight, 0, 1000) && range(entry.count, 0, 999));
  if (!valid) return;
  return { rolls: [...table.rolls], empty: table.empty, entries: table.entries.map(({ item, weight, count }) => ({ item, weight, count: [...count] })) };
}

// A stored block, keeping only the values that are sound (a bad one falls back to the NPC's own); nothing left: none.
export function readActorStats(raw: unknown): ActorStats | undefined {
  if (!raw || typeof raw !== "object") return;
  const s = raw as Record<string, unknown>;
  const out: ActorStats = {};
  if (typeof s.behaviour === "string" && (ACTOR_BEHAVIOURS as readonly string[]).includes(s.behaviour)) out.behaviour = s.behaviour;
  if (ACTOR_FACTIONS.includes(s.faction as Faction)) out.faction = s.faction as Faction;
  if (typeof s.attacksAll === "boolean") out.attacksAll = s.attacksAll;
  if (typeof s.melee === "boolean") out.melee = s.melee;
  for (const key of Object.keys(ACTOR_NUMBER_STATS) as ActorNumberStat[]) {
    if (number(s[key], ACTOR_NUMBER_STATS[key].min, ACTOR_NUMBER_STATS[key].max)) out[key] = s[key] as number;
  }
  if (range(s.damage, 0, ACTOR_DAMAGE_MAX)) out.damage = [s.damage[0], s.damage[1]];
  // (a table id that is gone later just gives nothing)
  const loot = typeof s.loot === "string" ? (/^[a-z]{1,30}$/.test(s.loot) ? s.loot : undefined) : readLootTable(s.loot);
  if (loot !== undefined) out.loot = loot;
  return Object.keys(out).length ? out : undefined;
}
