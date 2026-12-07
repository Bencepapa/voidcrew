// Run: npx tsx src/game/neutralActors.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "./mapFormat";

// (the game's modules read Vite's import.meta.env / import.meta.glob, which plain node lacks: stand-ins are put in their place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("./mapFormat");
const { ACTOR_TYPES, actorFromSpec, actorWake, stepActors } = await import("./actors");
type ActorState = import("./actors").ActorState;
const { applyHit } = await import("./combat");
const { NEUTRAL_CALM_MS, neutralCalm, neutralProvoked, sharedActorBehaviour } = await import("./neutralActors");

// a 9 x 5 room, walls round it
const map = parseMap("neutral", {
  name: "t", deck: 1, start: { x: 1, y: 2, facing: "E" },
  layout: Array.from({ length: 5 }, (_, y) => Array.from({ length: 9 }, (_, x) => (x === 0 || y === 0 || x === 8 || y === 4 ? "W" : ".")).join("")),
} as unknown as MapFile);

const CALM = 5000;
ACTOR_TYPES.test_neutral = { ...ACTOR_TYPES.wolf1, name: "A bat", neutral: { calmMs: CALM } };

// ---- the helpers
assert.equal(neutralCalm(ACTOR_TYPES.wolf1, {}, 0), false, "a type that isn't neutral is never calm");
assert.equal(neutralCalm(ACTOR_TYPES.test_neutral, {}, 0), true, "never provoked: calm");
assert.equal(neutralProvoked(ACTOR_TYPES.test_neutral, { provokedAt: 1000 }, 1000 + CALM - 1), true);
assert.equal(neutralCalm(ACTOR_TYPES.test_neutral, { provokedAt: 1000 }, 1000 + CALM), true);
assert.equal(actorWake({ actor: "test_neutral", cell: { x: 1, y: 1 }, facing: "E", patrol: [] }, "fooled"), undefined,
  "the ship's stance leaves it be");
assert.deepEqual(sharedActorBehaviour(false).passive, { fleeMs: 7000, fleeSpeed: 2.2 }, "an upload is harmless by default");
assert.deepEqual(sharedActorBehaviour(true).neutral, { calmMs: NEUTRAL_CALM_MS });
// a decor creature: harmless, flagged ambient, never neutral (even if the neutral box is on)
assert.equal(sharedActorBehaviour(true, true).ambient, true);
assert.equal(sharedActorBehaviour(true, true).neutral, undefined);
assert.ok(sharedActorBehaviour(false, true).passive);
assert.equal(sharedActorBehaviour(false).ambient, undefined);
assert.equal(sharedActorBehaviour(true).passive, undefined);
assert.ok(sharedActorBehaviour(true).damage![1] > 0, "a provoked upload can hurt");

// ---- calm -> provoked -> calm, with the party right in front of it
const party = { x: 3, y: 2 };
let now = 0;
// two of them face the party, each next to it (no route: it would wander - held still by long waits instead)
let actors: ActorState[] = [
  { ...actorFromSpec(map, { actor: "test_neutral", cell: { x: 2, y: 2 }, facing: "E", patrol: [] }, 0, now) },
  { ...actorFromSpec(map, { actor: "test_neutral", cell: { x: 4, y: 2 }, facing: "W", patrol: [] }, 1, now) },
];
const hold = (list: ActorState[]) => list.map((a) => (a.hostile ? a : { ...a, cell: a.id ? { x: 4, y: 2 } : { x: 2, y: 2 }, from: a.id ? { x: 4, y: 2 } : { x: 2, y: 2 }, moveStart: -1e9 }));
const run = (ms: number) => {
  const attackers = new Set<number>();
  const alarms: number[] = [];
  for (let end = now + ms; now < end;) {
    now += 100;
    const out = stepActors(map, hold(actors), now, party, () => false);
    actors = out.actors;
    for (const a of out.attacks) attackers.add(a.actor);
    alarms.push(...out.alarms.map((a) => a.actor));
  }
  return { attackers, alarms };
};

let seen = run(4000);
assert.equal(seen.attackers.size, 0, "calm: it never attacks, though the party stands in front of it");
assert.equal(seen.alarms.length, 0, "nor calls it in");
assert.ok(actors.every((a) => !a.hostile));

// the party hits the first one
const hit = applyHit(actors[0], "torso", { name: "pistol", kind: "shot", amount: [1, 1], cooldownMs: 0 }, now);
assert.equal(hit.actor.provokedAt, now, "the crew's hit provokes it");
const provokedAt = now;
actors = [hit.actor, actors[1]];
seen = run(CALM - 1000);
assert.ok(seen.attackers.has(0), "provoked: it fights");
assert.ok(!seen.attackers.has(1), "the other one stays out of it (no swarm)");
assert.equal(actors[1].hostile, false);

// no further hit: calm again once calmMs has passed
seen = run(provokedAt + CALM + 1000 - now);
assert.equal(actors[0].hostile, false, "calmed down");
assert.equal(actors[0].lastSeenCell, null);
const late = run(3000);
assert.equal(late.attackers.size, 0, "and it leaves the party be again");

// a hit from something else (a fire, another NPC's bite: hitAt without provokedAt) doesn't provoke it
actors = [{ ...actors[0], hitAt: now }, actors[1]];
assert.equal(run(2000).attackers.size, 0);
console.log("neutralActors ok");
