// Run: npx tsx src/game/perchedCreatures.test.ts
import assert from "node:assert/strict";
import type { ActorState } from "./actors";
import type { CreatureSpawnSpec } from "./creatureSpawns";
import type { AttachmentContext } from "./mapEnvironment";
import type { ResolvedPerch } from "./perchPositions";
import {
  LAND_MS, NPC_STARTLE, REST_CALM_MS, STARTLE_MS, TAKEOFF_MS, creaturePoses, facingDirection, findPerch, perchBlend,
  perchedRest, planCreatureSpawns, restGoal, restHolds, restSpot, spotView, startledBy, tickRest, type RestType, type RestWorld,
} from "./perchedCreatures";

const ctx: AttachmentContext = { time: "day", rain: false, snow: false, flags: new Set() };
const perch = (key: string, x: number, y: number, extra: Partial<ResolvedPerch> = {}): ResolvedPerch => ({
  key, source: "model", id: key, pose: "sit", tags: ["tree"], capacity: 1,
  world: { x, y: 0.5, z: y }, cell: { x, y }, ...extra,
});

// --- which poses a type rests in
assert.deepEqual(creaturePoses({ hangRow: 4 }), ["hang"], "a sheet with a hanging row: a bat hangs");
assert.deepEqual(creaturePoses({}), ["sit"], "else it sits (a bird, an insect)");
assert.deepEqual(creaturePoses({ stationary: true }), [], "a fixture never perches");
assert.deepEqual(creaturePoses({ crawler: true }), []);
assert.deepEqual(creaturePoses(undefined), []);

// --- spawn planning
const perches = [
  perch("a", 1, 1), perch("b", 2, 1, { capacity: 2 }), perch("c", 3, 1, { tags: ["grave"] }),
  perch("d", 4, 1, { pose: "hang", tags: ["beam"] }),
];
const sure = (actor: string, max: number, tags?: string[]): CreatureSpawnSpec => ({ actor, chance: { base: 1 }, max, ...(tags && { tags }) });
const poses = (actor: string) => (actor === "bat" ? ["hang" as const] : actor === "crow" ? ["sit" as const] : []);
const plan = (rows: CreatureSpawnSpec[], scope = "7|deck") => planCreatureSpawns(rows, perches, { scope, ctx, poses });

// a sure row fills what fits: pose and tags, each perch's capacity, up to its max
let placed = plan([sure("crow", 10, ["tree"])]);
assert.deepEqual(placed.map((p) => `${p.perch.key}${p.slot}`).sort(), ["a0", "b0", "b1"]);
placed = plan([sure("crow", 10)]);
assert.deepEqual(placed.map((p) => `${p.perch.key}${p.slot}`).sort(), ["a0", "b0", "b1", "c0"], "no tags: any sitting perch");
assert.deepEqual(plan([sure("bat", 10)]).map((p) => p.perch.key), ["d"], "a hanging creature: only hanging perches");
assert.equal(plan([sure("crow", 2)]).length, 2, "the row's max");
assert.equal(plan([sure("crow", 0)]).length, 0);
assert.equal(plan([sure("rat", 5)]).length, 0, "a type that can't perch gets none");
// two rows share the perches' room
placed = plan([sure("crow", 10, ["tree"]), sure("crow", 10, ["tree", "grave"])]);
assert.deepEqual(placed.filter((p) => p.row === 1).map((p) => p.perch.key), ["c"], "the second row: only what is left");
// never chance: none; a modifier can rule it out
assert.equal(plan([{ actor: "crow", chance: { base: 0 }, max: 5 }]).length, 0);
assert.equal(plan([{ actor: "crow", chance: { base: 1, mods: [{ when: "day", mul: 0 }] }, max: 5 }]).length, 0);
// deterministic per scope: the same rows, perches and scope, the same creatures
const half = [{ actor: "crow", chance: { base: 0.5 }, max: 50 }];
const many = Array.from({ length: 40 }, (_, i) => perch(`p${i}`, i, 0));
const roll = (scope: string) => planCreatureSpawns(half, many, { scope, ctx, poses }).map((p) => p.perch.key).join();
assert.equal(roll("1|deck"), roll("1|deck"));
assert.notEqual(roll("1|deck"), roll("2|deck"), "another seed: other creatures");
const count = roll("1|deck").split(",").length;
assert.ok(count > 5 && count < 35, `about half of them sit (${count})`);
// a prop's chance factor
assert.equal(planCreatureSpawns(half, many, { scope: "1|deck", ctx, poses, chanceMul: () => 0 }).length, 0);

// --- spots
const bill = perch("prop:0:top", 2.3, 1, {
  source: "billboard", world: { x: 2.3, y: 0.9, z: 1 }, propIndex: 0,
  plane: { propIndex: 0, local: { x: 0.15, y: 0.2, z: 0.01 }, inParentPlane: true },
});
const billSpot = restSpot(bill, 0, [{ scale: 2 }]);
assert.deepEqual(billSpot.plane, { pivotX: 2, pivotZ: 1, across: 0.3, out: 0.04 }, "the sprite's pivot and the scaled offset");
// seen from straight south of the pivot the spot is just across the sprite; from the east it turns with it
let view = spotView(billSpot, 2, 10);
assert.ok(Math.abs(view.x - 2.3) < 1e-9 && Math.abs(view.z - 1.04) < 1e-9 && Math.abs(view.yaw) < 1e-9);
view = spotView(billSpot, 12, 1);
assert.ok(Math.abs(view.x - 2.04) < 1e-9 && Math.abs(view.z - 0.7) < 1e-9, "the spot turns with the sprite");
// elsewhere it stays put; a second on the same perch sits beside the first
const plain = restSpot(perch("x", 5, 5), 0);
assert.deepEqual(spotView(plain, 5, 9), { x: 5, y: 0.5, z: 5, yaw: 0 });
assert.notDeepEqual(restSpot(perch("x", 5, 5), 1).world, plain.world);
assert.equal(facingDirection(0, "N"), "S");
assert.equal(facingDirection(90, "N"), "W");
assert.equal(facingDirection(265, "N"), "E");
assert.equal(facingDirection(undefined, "N"), "N");

// --- the state machine
const types: Record<string, RestType> = {
  crow: { passive: { fleeMs: 1000, fleeSpeed: 2 } },
  bat: { neutral: { calmMs: 20000 }, hangRow: 3 },
  wolf: {},
  butterfly: { passive: { fleeMs: 1000, fleeSpeed: 2 }, ambient: true },
};
const base = (id: number, type: string, x: number, y: number, extra: Partial<ActorState> = {}): ActorState => ({
  id, type, cell: { x, y }, y: 0, from: { x, y }, fromY: 0, moveStart: -1e6, facing: "S", patrol: [{ x, y }], target: 0, forward: true,
  waitUntil: 0, moveMs: 400, hp: 5, hostile: false, lastSeenAt: -1e9, lastSeenCell: null, retreatSteps: 0, advanced: false,
  volleyLeft: 0, lastAttack: -1e9, stunnedUntil: 0, disarmedUntil: 0, slowedUntil: 0, hitAt: -1e9, diedAt: null,
  dormant: false, fooled: false, ...extra,
});
const sitting = (id: number, type: string, p: ResolvedPerch, now = 0) =>
  base(id, type, p.cell.x, p.cell.y, { rest: perchedRest(restSpot(p, 0), creaturePoses(types[type]), undefined, now) });
const world = (over: Partial<RestWorld> = {}): RestWorld => ({
  now: 1000, party: { x: 20, y: 20 }, noises: [], perches: [], typeOf: (name) => types[name],
  spotOf: (p, slot) => restSpot(p, slot), ...over,
});

const crow = sitting(1, "crow", perch("a", 5, 5));
assert.ok(restHolds(crow) && perchBlend(crow.rest, 0) === 1, "spawned settled on its perch");
// nothing about: the very same array
const calm = [crow];
assert.equal(tickRest(calm, world()), calm);
// the party close by startles it: it takes off, away from the party
let next = tickRest(calm, world({ party: { x: 6, y: 6 } }))[0];
assert.equal(next.rest?.mode, "startled");
assert.deepEqual(next.rest?.from, { x: 6, y: 6 });
assert.equal(next.waitUntil, 1000 + TAKEOFF_MS, "it holds still while it takes off");
assert.deepEqual(restGoal(next.rest), { flee: { x: 6, y: 6 } });
assert.ok(perchBlend(next.rest, 1000) === 1 && perchBlend(next.rest, 1000 + TAKEOFF_MS) === 0, "drawn from the perch up into the air");
// a noise: within its radius it startles, beyond it not
assert.equal(tickRest(calm, world({ noises: [{ x: 9, y: 5, radius: 5 }] }))[0].rest?.mode, "startled");
assert.equal(tickRest(calm, world({ noises: [{ x: 12, y: 5, radius: 5 }] })), calm);
// a hit (after it settled)
assert.equal(tickRest([{ ...crow, hitAt: 500 }], world())[0].rest?.mode, "startled");
// another NPC close by - not another resting creature, nor a decor one
const wolf = base(2, "wolf", 5, 6);
assert.equal(tickRest([crow, wolf], world())[0].rest?.mode, "startled");
assert.equal(tickRest([crow, base(3, "wolf", 5, 5 + NPC_STARTLE + 1)], world())[0].rest?.mode, "perched");
assert.equal(tickRest([crow, sitting(4, "crow", perch("n", 5, 6))], world())[0].rest?.mode, "perched");
assert.equal(tickRest([crow, base(5, "butterfly", 5, 6)], world())[0].rest?.mode, "perched");
assert.equal(startledBy(base(7, "crow", 5, 5), [], world({ party: { x: 5, y: 5 } })), null, "no rest: nothing to startle off");

// startled -> flying once it has got away
const startled = tickRest(calm, world({ party: { x: 6, y: 6 } }))[0];
assert.equal(tickRest([startled], world({ now: 1000 + STARTLE_MS - 1 }))[0], startled);
const flying = tickRest([startled], world({ now: 1000 + STARTLE_MS }))[0];
assert.equal(flying.rest?.mode, "flying");
assert.equal(flying.rest?.spot, null);
assert.equal(restGoal(flying.rest), null, "flying about: as a harmless one goes");
// an ordinary fighter gives up resting once startled
const wolfSitting = sitting(6, "wolf", perch("w", 1, 1));
const wolfStartled = tickRest([wolfSitting], world({ party: { x: 1, y: 2 } }))[0];
assert.equal(wolfStartled.rest?.mode, "startled");
assert.equal(tickRest([wolfStartled], world({ now: 1000 + STARTLE_MS }))[0].rest, undefined);

// flying: after the calm spell it heads for the nearest free perch that suits it, away from the party
const later = 1000 + STARTLE_MS + REST_CALM_MS;
const near = perch("near", 7, 5), far = perch("far", 11, 5), grave = perch("grave", 6, 5, { tags: ["grave"] });
assert.equal(tickRest([flying], world({ now: later - 1, perches: [near, far] }))[0], flying, "not yet");
let seeking = tickRest([flying], world({ now: later, perches: [near, far] }))[0];
assert.equal(seeking.rest?.spot?.key, "near");
assert.deepEqual(restGoal(seeking.rest), { seek: { x: 7, y: 5 } });
// one already taken (capacity 1) is skipped; one with the party next to it too; tags must fit
const taker = sitting(9, "crow", near);
assert.equal(findPerch(flying, [flying, taker], world({ perches: [near, far] }))?.key, "far");
assert.equal(findPerch(flying, [flying], world({ perches: [near, far], party: { x: 7, y: 6 } }))?.key, "far");
const picky = { ...flying, rest: { ...flying.rest!, tags: ["grave"] } };
assert.equal(findPerch(picky, [picky], world({ perches: [near, far, grave] }))?.key, "grave");
// none: it looks again a bit later
const lost = tickRest([flying], world({ now: later, perches: [] }))[0];
assert.equal(lost.rest?.spot, null);
assert.ok((lost.rest?.lookAt ?? 0) > later);
// next to its perch and still: it lands (perched again, drawn coming down onto it)
const arrived = { ...seeking, cell: { x: 6, y: 5 }, from: { x: 6, y: 5 } };
const landed = tickRest([arrived], world({ now: later + 5000, perches: [near] }))[0];
assert.equal(landed.rest?.mode, "perched");
assert.equal(landed.waitUntil, later + 5000 + LAND_MS);
assert.ok(perchBlend(landed.rest, later + 5000) === 0 && perchBlend(landed.rest, later + 5000 + LAND_MS) === 1);
// still on its way (mid-step): not yet
const stepping = { ...arrived, moveStart: later + 4900 };
assert.equal(tickRest([stepping], world({ now: later + 5000, perches: [near] }))[0], stepping);
// the party comes close to where it was heading: it gives that one up
seeking = tickRest([seeking], world({ now: later + 100, perches: [near], party: { x: 7, y: 6 } }))[0];
assert.equal(seeking.rest?.spot, null);

// a neutral bat hit on its perch: startled, and while provoked it fights (no perch to head for)
const bat = sitting(10, "bat", perch("beam", 3, 3, { pose: "hang" }));
assert.deepEqual(bat.rest?.poses, ["hang"]);
const hit = tickRest([{ ...bat, hitAt: 900, provokedAt: 900 }], world())[0];
assert.equal(hit.rest?.mode, "startled");
const batFlying = tickRest([hit], world({ now: 1000 + STARTLE_MS }))[0];
assert.equal(batFlying.rest?.mode, "flying", "a neutral one keeps its rest: it settles again once calm");
const provoked = { ...batFlying, rest: { ...batFlying.rest!, spot: restSpot(perch("beam", 3, 3, { pose: "hang" }), 0) } };
assert.equal(tickRest([provoked], world({ now: 1000 + STARTLE_MS + 10 }))[0].rest?.spot, null);
// a dead one: left as it is
const dead = { ...crow, diedAt: 10 };
assert.equal(tickRest([dead], world({ party: { x: 5, y: 5 } }))[0], dead);

console.log("perchedCreatures tests passed");
