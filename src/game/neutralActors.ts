// NPCs neutral until attacked (ActorType.neutral, e.g. a bat): they keep to themselves - never attack, raise no
// alarm, wander like the harmless ones - until the crew hurts one. That one alone (no swarm) turns on the crew and
// fights as any hostile one; after the type's calmMs with no further hit from the crew it is neutral again.
import type { ActorState, ActorType } from "./actors";

// how long a neutral one stays provoked after the crew's last hit, unless its type says otherwise (game ms)
export const NEUTRAL_CALM_MS = 20000;

// whether the crew's last hit (ActorState.provokedAt) still has it fighting
export const neutralProvoked = (type: Pick<ActorType, "neutral">, actor: Pick<ActorState, "provokedAt">, now: number): boolean =>
  !!type.neutral && actor.provokedAt !== undefined && now - actor.provokedAt < type.neutral.calmMs;

// a neutral type keeping to itself at `now` (not provoked)
export const neutralCalm = (type: Pick<ActorType, "neutral">, actor: Pick<ActorState, "provokedAt">, now: number): boolean =>
  !!type.neutral && !neutralProvoked(type, actor, now);

// How an uploaded (shared) NPC behaves, by its definition's `neutral` box: harmless (flees when hit - the
// default) or neutral until attacked, then fighting hand to hand (a beast's bite or claws).
// An ambient one (decor: a butterfly) behaves as a harmless one and is flagged so nobody aims at or fights it.
export function sharedActorBehaviour(neutral: boolean | undefined, ambient?: boolean): Partial<ActorType> {
  if (ambient) return { passive: { fleeMs: 7000, fleeSpeed: 2.2 }, neutral: undefined, melee: undefined, damage: [0, 0], ambient: true };
  if (!neutral) return { passive: { fleeMs: 7000, fleeSpeed: 2.2 }, neutral: undefined, melee: undefined, damage: [0, 0], ambient: undefined };
  return {
    passive: undefined, ambient: undefined, neutral: { calmMs: NEUTRAL_CALM_MS }, melee: true, damage: [2, 5], attackRange: 1,
    attackCooldownMs: 1300, accuracy: 0.8, falloff: 0,
    tactics: { shotPauseMs: 400, retreat: [0, 0], seeksCover: false, advance: false, closesIn: true, minRange: 1 },
  };
}
