// Run: npx tsx src/game/forces.test.ts
import assert from "node:assert/strict";
import { forceAt, forceOf, type Force } from "./forces";

const at: [number, number, number] = [0, 0, 0];
const field = (patch: Partial<Force>): Force[] => [{ ...forceOf({ pull: 0, ...patch }), x: 0, y: 0, z: 0 }];

assert.equal(forceAt(field({ pull: 1 }), 1, 0, 0, 0, at), false);
assert.ok(at[0] < 0 && at[1] === 0);
forceAt(field({ pull: -1 }), 1, 0, 0, 0, at);
assert.ok(at[0] > 0);
assert.equal(forceAt(field({ pull: 1 }), 0.01, 0, 0, 0, at), true);
forceAt(field({ gravity: 1 }), 0.5, 0, 0, 0, at);
assert.ok(at[1] < 0);
forceAt(field({ whirl: 1 }), 0.5, 0, 0, 0, at);
assert.ok(Math.abs(at[0]) < 1e-9 && at[2] !== 0);
forceAt(field({ pull: 3 }), 5, 0, 0, 0, at);
assert.deepEqual(at, [0, 0, 0]);
console.log("forces ok");
