// A Void Fantasy attack resolved (see frontAttack.ts for whom it goes at): each shot of the weapon's burst rolls
// the hit chance; a hit lands on the body (no part picked: the torso's plain damage, plus the weapon's own stun)
// through applyHit. Pure apart from the injected roll; the caller applies the result.
import { applyHit, type Weapon } from "./combat";
import { frontHitChance, type FrontAttack } from "./frontAttack";
import type { ActorState } from "./actors";

export type StrikeLog = { text: string; tone?: "warn" };
// the log's words (i18n's t with the combat.* keys - see i18n/en/combat.ts)
export type Say = (key: StrikeKey, values?: Record<string, string | number>) => string;
export type StrikeKey =
  | "combat.swingBlocked" | "combat.fireBlocked" | "combat.swingAir" | "combat.fireNothing" | "combat.wall" | "combat.obstacle"
  | "combat.miss" | "combat.hit" | "combat.hitKilled" | "combat.hitEffect" | "combat.playingDead"
  | "combat.stunned" | "combat.disarmed" | "combat.slowed";

export function resolveFrontStrike(input: {
  attack: Exclude<FrontAttack, { kind: "unreachable" }>;
  actors: readonly ActorState[];
  weapon: Weapon;
  melee: boolean;
  mateName: string;
  // what the target is called ("wolf"), and what a hurt one does next (fright - see actors.ts's scared)
  nameOf: (actor: ActorState) => string;
  afterHit: (actor: ActorState, damage: number) => ActorState;
  // the target's cover from the party (0..1; see the viewport's party cover), unmeasured: 1
  cover: number;
  now: number;
  say: Say;
  random?: () => number;
}): { actors: ActorState[]; logs: StrikeLog[]; hits: number; killed: boolean } {
  const { attack, weapon, melee, mateName: who, nameOf, afterHit, cover, now, say } = input;
  const random = input.random ?? Math.random;
  let actors = [...input.actors];
  const logs: StrikeLog[] = [];
  if (attack.kind !== "actor") {
    const text =
      attack.kind === "blocked"
        ? say(melee ? "combat.swingBlocked" : "combat.fireBlocked", { who, what: say(attack.hit === "wall" ? "combat.wall" : "combat.obstacle") })
        : say(melee ? "combat.swingAir" : "combat.fireNothing", { who });
    logs.push({ text });
    return { actors, logs, hits: 0, killed: false };
  }
  const chance = frontHitChance(weapon, attack.distance, cover);
  const odds = Math.round(chance * 100);
  let hits = 0;
  let killed = false;
  const burst = Math.max(1, weapon.burst ?? 1);
  for (let i = 0; i < burst; i++) {
    const target = actors.find((a) => a.id === attack.actor);
    if (!target || target.diedAt !== null) break;
    const name = nameOf(target);
    if (random() >= chance) {
      logs.push({ text: say("combat.miss", { who, target: name, odds }) });
      continue;
    }
    const hit = applyHit(target, "torso", weapon, now);
    const next = hit.killed ? hit.actor : afterHit(hit.actor, hit.damage);
    if (!target.playingDead && next.playingDead) logs.push({ text: say("combat.playingDead", { target: name }) });
    actors = actors.map((a) => (a.id === target.id ? next : a));
    hits++;
    killed ||= hit.killed;
    const values = { who, target: name, damage: hit.damage, odds };
    const effect = hit.effect as "stunned" | "disarmed" | "slowed" | null;
    logs.push(
      hit.killed
        ? { text: say("combat.hitKilled", values) }
        : effect
          ? { text: say("combat.hitEffect", { ...values, effect: say(`combat.${effect}`) }), tone: "warn" }
          : { text: say("combat.hit", values) },
    );
  }
  return { actors, logs, hits, killed };
}
