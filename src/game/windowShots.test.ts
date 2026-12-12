import assert from "node:assert/strict";
import { countWindowShot, readWindowShots } from "./windowShots";
import { changeWindowFinish } from "./windowGlass";

assert.deepEqual(readWindowShots({ hits: 2, chance: 0.5 }), { hits: 2, chance: 0.5 });
for (const value of [undefined, null, [], {}, { hits: 0, chance: 1 }, { hits: 1.5, chance: 1 },
  { hits: 1, chance: -1 }, { hits: 1, chance: Infinity }, { hits: "2", chance: 1 }]) {
  assert.equal(readWindowShots(value), undefined);
}
const settings = { hits: 3, chance: 0.5 };
assert.equal(countWindowShot(settings, "clear", 0, () => 0.5), undefined);
assert.deepEqual(countWindowShot(settings, "wired", 0, () => 0.49), { count: 1, action: "crack-glass" });
assert.deepEqual(countWindowShot(settings, "cracked", 1, () => 0), { count: 2, action: "crack-glass" });
assert.deepEqual(countWindowShot(settings, "cracked", 2, () => 0), { count: 3, action: "break-glass" });
assert.deepEqual(countWindowShot({ hits: 1, chance: 1 }, "clear", 0, () => 0.99), { count: 1, action: "break-glass" });
const unused = () => assert.fail("Cannot count this shot");
assert.equal(countWindowShot(settings, "broken", 3, unused), undefined);
assert.equal(countWindowShot(settings, "none", 0, unused), undefined);
assert.equal(countWindowShot({ hits: 1, chance: 0 }, "clear", 0, unused), undefined);
assert.equal(changeWindowFinish("crack-glass", "broken", "wired"), "broken");
assert.equal(changeWindowFinish("break-glass", "clear", "clear"), "broken");
assert.equal(changeWindowFinish("seal-breach", "cracked", "wired"), "wired");
assert.equal(changeWindowFinish("seal-breach", "broken", "cracked"), "clear");
assert.equal(changeWindowFinish("seal-breach", "broken", "broken"), "clear");
