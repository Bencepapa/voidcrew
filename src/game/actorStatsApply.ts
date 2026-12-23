// Puts the Asset Manager's settings (actorStats.ts) on an NPC type.
import { ACTOR_TYPES, type ActorType } from "./actors";
import type { ActorStats } from "./actorStats";
import { FANTASY_BEHAVIOURS } from "./fantasyBehaviours";
import { ITEM_TYPES, isSharedPickupId, LOOT_TABLES } from "./items";
import { NEUTRAL_CALM_MS } from "./neutralActors";

// the items a custom drop may hold (uploaded pickups are left out: a map doesn't know to load them for an NPC)
export const lootItemIds = () => Object.keys(ITEM_TYPES).filter(id => !isSharedPickupId(id));

// The NPCs as the code has them: a behaviour is copied from these, whatever was set on them since. Read on first
// use (the modules import each other), before any draft or definition can have changed one.
let codeTypes: Record<string, ActorType> | undefined;

const BEHAVIOUR_KEYS = [
  "moveMs", "waitMs", "hp", "damage", "attackRange", "attackCooldownMs", "accuracy", "falloff", "sight", "fieldOfView",
  "huntSight", "hearing", "alertMs", "tactics", "melee", "faction", "fear", "passive", "neutral", "friendly", "crawler",
  "stationary", "loot", "morale", "kin", "fearless", "restless",
] as const satisfies readonly (keyof ActorType)[];

export function behaviourFields(behaviour: string): Partial<ActorType> {
  codeTypes ??= { ...ACTOR_TYPES };
  const source: Partial<ActorType> | undefined = Object.hasOwn(FANTASY_BEHAVIOURS, behaviour)
    ? FANTASY_BEHAVIOURS[behaviour as keyof typeof FANTASY_BEHAVIOURS] : codeTypes[behaviour];
  return source ? Object.fromEntries(BEHAVIOUR_KEYS.map(key => [key, source[key]])) : {};
}

// The type with the stats on it. `id` names the NPC (its own drop table is registered under it); `flags` are its
// neutral and ambient boxes, which win over the copied behaviour as they do over the NPC's own.
export function applyActorStats(type: ActorType, id: string, stats: ActorStats | undefined,
  flags: { neutral?: boolean; ambient?: boolean } = {}): ActorType {
  behaviourFields("robot1"); // (takes the snapshot before the first change)
  if (!stats) return type;
  const { behaviour, loot, ...values } = stats;
  let next: ActorType = type;
  if (behaviour) {
    next = { ...type, ...behaviourFields(behaviour) };
    if (flags.neutral) next = { ...next, neutral: next.neutral ?? { calmMs: NEUTRAL_CALM_MS }, passive: undefined };
    if (flags.ambient) next = { ...next, neutral: undefined, passive: next.passive ?? type.passive ?? { fleeMs: 7000, fleeSpeed: 2.2 } };
  }
  next = { ...next, ...values, ...(flags.ambient ? { damage: [0, 0] as [number, number] } : {}) };
  if (loot === "none") next.loot = undefined;
  else if (typeof loot === "string") next.loot = loot;
  else if (loot) {
    next.loot = `npc:${id}`;
    LOOT_TABLES[next.loot] = loot;
  }
  return next;
}
