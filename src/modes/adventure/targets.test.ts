import assert from "node:assert/strict";
import type { GameMap } from "../../game/types";
import { doorAhead, standOff, targetReached } from "./targets";

// stops short of the thing, on the side one comes from
assert.deepEqual(standOff({ x: 2, z: 2 }, { x: 2, z: 5 }), { x: 2, z: 2.6 });
// already near: stays
assert.deepEqual(standOff({ x: 2, z: 2 }, { x: 2.1, z: 2 }), { x: 2.1, z: 2 });

assert.equal(targetReached({ point: { x: 3, z: 3 } }, 3, 4), true);
assert.equal(targetReached({ point: { x: 3, z: 3 } }, 3, 5), false);
// a door counts from its cell, not from the spot clicked
assert.equal(targetReached({ point: { x: 3.4, z: 3 }, door: { x: 3, y: 2 } }, 3, 3), true);

const map = { doors: [{ cell: { x: 1, y: 0 } }] } as unknown as GameMap;
const closed = new Set<string>();
assert.deepEqual(doorAhead(map, { x: 1, z: 1, yaw: 0 }, closed), { x: 1, y: 0 });
assert.equal(doorAhead(map, { x: 1, z: 1, yaw: Math.PI }, closed), null);
assert.equal(doorAhead(map, { x: 1, z: 1, yaw: 0 }, new Set(["1,0"])), null);
