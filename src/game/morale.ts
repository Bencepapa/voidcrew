// The courage of the living (ActorType.morale): hurt below a share of its health one runs for a while - later with
// its own kind round it, and at once when those who gave it heart have fallen. The undead have none to lose.
import type { ActorState, ActorType } from "./actors";
import type { Vec2 } from "./types";

export interface Morale {
  // alone it runs once it has less than this share of its health
  breaksAt: number;
  // how much lower that is for each of its kind near
  perAlly: number;
  // for how long after it was last hurt (game ms)
  fleeMs: number;
}
export type MoraleType = Pick<ActorType, "morale" | "kin" | "hp">;
type Member = Pick<ActorState, "id" | "type" | "cell" | "diedAt" | "friendly" | "dormant" | "playingDead">;

// how near (cells) one of its kind gives it heart
export const KIN_NEAR = 5;

const near = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y) <= KIN_NEAR;

export const kinNear = (actor: Member, actors: readonly Member[], typeOf: (name: string) => MoraleType | undefined): number => {
  const kin = typeOf(actor.type)?.kin;
  return kin === undefined ? 0 : actors.filter(o =>
    o.id !== actor.id && o.diedAt === null && !o.friendly && !o.dormant && !o.playingDead && typeOf(o.type)?.kin === kin && near(o.cell, actor.cell)).length;
};

/** Whether it has lost heart: it runs (cornered, it fights on). */
export function losesHeart(actor: Member & Pick<ActorState, "hp" | "hitAt">, actors: readonly Member[], typeOf: (name: string) => MoraleType | undefined, now: number): boolean {
  const type = typeOf(actor.type);
  if (!type?.morale || now - actor.hitAt >= type.morale.fleeMs) return false;
  const share = actor.hp / type.hp;
  if (share >= type.morale.breaksAt) return false;
  return share < type.morale.breaksAt - type.morale.perAlly * kinNear(actor, actors, typeOf);
}
