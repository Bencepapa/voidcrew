import assert from "node:assert/strict";
import type { ActorState } from "../actors";
import type { GameMap } from "../types";
import { restoredActors, restoredOperables } from "./restoreLevel";
import { actorsKeyOf, type RunSave } from "./saveFormat";

const spec = (actor: string, uid: string) => ({ actor, uid, cell: { x: 0, y: 0 }, facing: "S", patrol: [] });
const state = (id: number, type: string, hp: number, x = 0) => ({ id, type, hp, y: 0, cell: { x, y: 0 }, from: { x: 1, y: 0 }, patrol: [], target: 0 }) as unknown as ActorState;
const level = (...actors: ReturnType<typeof spec>[]) => ({ actors, items: [{ uid: "0" }, { uid: "1" }], cells: [["floor", "floor", "wall"]] }) as unknown as GameMap;

const then = level(spec("wolf", "0"), spec("ogre", "1"), spec("bat", "2"));
const run = {
  actorsKey: actorsKeyOf(then), uids: { actors: ["0", "1", "2"], items: ["0", "1"] }, arrivals: [[1, 500]],
  actors: [state(0, "wolf", 1), state(1, "ogre", 2, 1), state(2, "bat", 3, 2), state(1000, "drone", 4)],
  operables: { spawned: { 1: true }, revealed: { 0: true } },
} as unknown as RunSave;
const known = (type: string) => type !== "gone";

// the same NPCs: just as they were, the reinforcements too
assert.equal(restoredActors(run, then, [], known).actors.length, 4);

// one put in before them, the wolf taken out: the ogre is still the wounded ogre; the bat stood where a wall is now
const now = level(spec("cat", "zz"), spec("ogre", "1"), spec("bat", "2"));
const back = restoredActors(run, now, [state(0, "cat", 9), state(1, "ogre", 99), state(2, "bat", 99)], known);
assert.deepEqual(back.actors.map(({ id, type, hp }) => [id, type, hp]), [[0, "cat", 9], [1, "ogre", 2], [2, "bat", 99]]);
assert.deepEqual(back.actors[1].from, back.actors[1].cell, "standing, not on its way");
const shifted = level(spec("ogre", "1"));
assert.deepEqual(restoredActors(run, shifted, [state(0, "ogre", 99)], known), { actors: [{ ...state(0, "ogre", 2, 1), from: { x: 1, y: 0 }, fromY: 0 }], arrivals: [[0, 500]] });
assert.deepEqual(restoredOperables(run, shifted).spawned, { 0: true });
// (another type in its place starts anew)
assert.equal(restoredActors(run, level(spec("troll", "1")), [state(0, "troll", 50)], known).actors[0].hp, 50);
// a save from before the identities: only an unchanged level goes on
assert.equal(restoredActors({ ...run, uids: undefined }, shifted, [state(0, "ogre", 99)], known).actors[0].hp, 99);
