// Run: npx tsx src/game/fantasyBehaviours.test.ts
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
const { applyActorStats } = await import("./actorStatsApply");
const { FANTASY_BEHAVIOURS, impliedBehaviour } = await import("./fantasyBehaviours");
const { losesHeart } = await import("./morale");
const { sharedActorBehaviour } = await import("./neutralActors");
const { settlesDown } = await import("./creatureRuntime");
const { tickRest } = await import("./perchedCreatures");

const W = 13, H = 9;
const map = parseMap("fantasy", {
  name: "t", deck: 1, start: { x: 1, y: 4, facing: "E" },
  layout: Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1 ? "W" : ".")).join("")),
} as unknown as MapFile);
// uploaded NPCs, harmless until a behaviour is given
const plain = { ...ACTOR_TYPES.robot1, ...sharedActorBehaviour(false) };
for (const key of Object.keys(FANTASY_BEHAVIOURS)) ACTOR_TYPES[`t_${key}`] = applyActorStats(plain, `t_${key}`, { behaviour: key });
ACTOR_TYPES.t_flyer = { ...ACTOR_TYPES.t_flyer, elevation: 0.5 };
const put = (sort: string, id: number, x: number, y: number, more: Partial<ActorState> = {}): ActorState =>
  ({ ...actorFromSpec(map, { actor: `t_${sort}`, cell: { x, y }, facing: "W", patrol: [] }, id, 0), ...more });
const typeOf = (name: string) => ACTOR_TYPES[name];
const party = { x: 6, y: 4 };
const run = (actors: ActorState[], ms: number, at = party, each?: (actors: ActorState[], now: number) => void, from = 100000) => {
  const hits = new Map<number, number>();
  for (let now = from; now < from + ms; now += 50) {
    const step = stepActors(map, actors, now, at, () => true);
    actors = step.actors as ActorState[];
    for (const attack of step.attacks) hits.set(attack.actor, (hits.get(attack.actor) ?? 0) + 1);
    each?.(actors, now);
  }
  return { actors, hits };
};

// ---- each one attacks of its own accord
for (const key of Object.keys(FANTASY_BEHAVIOURS)) {
  assert.equal(ACTOR_TYPES[`t_${key}`].passive, undefined, key);
  assert.ok(run([put(key, 0, 9, 4)], 12000).hits.get(0)! >= 2, `${key} attacks`);
}

// ---- courage: alone it runs, among its own it stands; the undead never run
const now = 100000;
const hurt = (sort: string, id: number, share: number, more: Partial<ActorState> = {}) =>
  put(sort, id, 7, 4, { hp: ACTOR_TYPES[`t_${sort}`].hp * share, hitAt: now - 100, hostile: true, lastSeenAt: now, lastSeenCell: party, ...more });
const wolf = hurt("packBeast", 0, 0.4);
const mates = [put("packBeast", 1, 8, 4), put("packBeast", 2, 8, 5)];
assert.equal(losesHeart(wolf, [wolf], typeOf, now), true, "a lone wolf");
assert.equal(losesHeart(wolf, [wolf, ...mates], typeOf, now), false, "in its pack");
assert.equal(losesHeart(wolf, [wolf, ...mates.map(m => ({ ...m, diedAt: now }))], typeOf, now), true, "its pack has fallen");
assert.equal(losesHeart(wolf, [wolf, put("human", 1, 8, 4), put("human", 2, 8, 5)], typeOf, now), true, "strangers are no pack");
assert.equal(losesHeart(hurt("packBeast", 0, 0.8), [], typeOf, now), false, "a scratch");
assert.equal(losesHeart(wolf, [wolf], typeOf, now + 60000), false, "it takes heart again");
assert.equal(losesHeart(hurt("undead", 0, 0.05), [], typeOf, now), false);
const far = (a: ActorState) => Math.hypot(a.cell.x - party.x, a.cell.y - party.y);
assert.ok(far(run([wolf], 3000).actors[0]) >= 3, "the lone wolf gets away");
const scared = run([hurt("undead", 0, 0.05, { fearedUntil: now + 60000 })], 5000);
assert.ok(far(scared.actors[0]) <= 1 && scared.hits.get(0)! >= 1, "no spell of fear moves the undead");

// ---- a flier never stands still, at peace or fighting
for (const [what, at] of [["at peace", { x: -50, y: -50 }], ["fighting", party]] as const) {
  let last = now, longest = 0, cell = "";
  run([settlesDown(put("flyer", 0, 9, 4), now)], 20000, at, ([a], t) => {
    if (`${a.cell.x},${a.cell.y}` !== cell) { cell = `${a.cell.x},${a.cell.y}`; last = t; }
    longest = Math.max(longest, t - last);
  });
  assert.ok(longest <= 1600, `${what}: it hung about for ${longest} ms`);
}
// ... and lands once it is left in peace, though it is an enemy
{
  const perch = { key: "p", pose: "sit", cell: { x: 3, y: 2 }, world: { x: 3, y: 1, z: 2 }, capacity: 1, tags: [] } as never;
  let actors: readonly ActorState[] = [settlesDown(put("flyer", 0, 9, 4), now)];
  for (let t = now; t < now + 40000; t += 50) {
    actors = tickRest(actors, { now: t, party: null, noises: [], perches: [perch], typeOf, spotOf: (p, slot) => ({ key: p.key, pose: p.pose, cell: p.cell, world: p.world, slot }) });
    actors = stepActors(map, actors as ActorState[], t, { x: -50, y: -50 }, () => true).actors as ActorState[];
  }
  assert.equal(actors[0].rest?.mode, "perched");
}

// ---- four in a cell: two on the ground and two over them, never more of either
{
  const crowd = [0, 1, 2, 3].map(i => put("undead", i, 8 + (i % 2), 3 + (i >> 1), { hostile: true, lastSeenAt: now, lastSeenCell: party }));
  const swarm = [4, 5, 6, 7].map(i => put("flyer", i, 9 + (i % 2), 5 + ((i - 4) >> 1), { hostile: true, lastSeenAt: now, lastSeenCell: party }));
  let most = 0;
  // (a dead end: one way to the party)
  const lane = parseMap("lane", { name: "t", deck: 1, start: { x: 1, y: 1, facing: "E" }, layout: ["WWWWWWWWWWWWW", "W...........W", "WWWWWWWWWWWWW"] } as unknown as MapFile);
  let actors = [...crowd, ...swarm].map((a, i) => ({ ...a, cell: { x: 3 + (i >> 1), y: 1 }, from: { x: 3 + (i >> 1), y: 1 }, patrol: [] }));
  for (let t = now; t < now + 20000; t += 50) {
    actors = stepActors(lane, actors, t, { x: 1, y: 1 }, () => true).actors as typeof actors;
    for (const a of actors) {
      const here = actors.filter(o => o.cell.x === a.cell.x && o.cell.y === a.cell.y);
      const air = here.filter(o => o.type === "t_flyer").length;
      assert.ok(air <= 2 && here.length - air <= 2, JSON.stringify([t, here.map(o => [o.id, o.cell, o.from])]));
      most = Math.max(most, here.length);
    }
  }
  assert.equal(most, 4);
}

// ---- the uploads that say nothing of themselves
assert.equal(impliedBehaviour("fantasy_actor_x", "Skeleton 01")?.behaviour, "undead");
assert.equal(impliedBehaviour("fantasy_actor_x", "Forest Bandit 02")?.behaviour, "human");
assert.equal(impliedBehaviour("fantasy_actor_x", "Undertaker"), undefined, "the harmless stay so");
assert.equal(impliedBehaviour("fantasy_actor_x", "Undertaker", [0, 0]), undefined);
assert.equal(impliedBehaviour("fantasy_actor_x", "Whoever", [2, 4])?.behaviour, "human", "given a damage, it fights");

// ---- the ship's rolled security stance is the sci-fi world's alone (it put two fantasy games in three to sleep)
for (const stance of ["dormant", "fooled"] as const) {
  const spec = (actor: string) => ({ actor, cell: { x: 1, y: 1 }, facing: "E" as const, patrol: [] });
  for (const actor of ["wolf1", "skeleton1", "fantasy_actor_x"]) assert.equal(actorWake(spec(actor), stance), undefined, actor);
  assert.equal(actorWake(spec("robot1"), stance)?.mode, stance);
  assert.equal(actorWake({ ...spec("wolf1"), wake: { mode: "dormant", level: 1 } }, stance)?.mode, "dormant", "set by hand: as set");
}
console.log("fantasyBehaviours ok");
