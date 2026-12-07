// Run: npx tsx src/game/switchSounds.test.ts
import assert from "node:assert/strict";
import { readSwitchSounds, resolveSwitchSounds, switchSoundFor, switchSoundIds } from "./switchSounds";
import type { PropType } from "./props";

assert.equal(readSwitchSounds(undefined), undefined);
assert.equal(readSwitchSounds({ on: " ", off: 3 }), undefined, "blank and junk ids are no sounds");
assert.deepEqual(readSwitchSounds({ on: " click ", off: "clack", open: "x" }), { on: "click", off: "clack" });

// map ?? type ?? none, one kind at a time
assert.deepEqual(resolveSwitchSounds(undefined, undefined), {});
assert.deepEqual(resolveSwitchSounds(undefined, { on: "a", off: "b" }), { on: "a", off: "b" });
assert.deepEqual(resolveSwitchSounds({ on: "c" }, { on: "a", off: "b" }), { on: "c", off: "b" });
assert.deepEqual(resolveSwitchSounds({ off: "d" }, undefined), { off: "d" });
assert.deepEqual(switchSoundIds({ on: "a", off: "b" }), ["a", "b"]);

const lever: PropType = { kind: "operable", model: "lever", size: [1, 1, 1], sounds: { on: "pull", off: "push" } } as PropType;
assert.equal(switchSoundFor(undefined, lever, true), "pull");
assert.equal(switchSoundFor({ off: "own" }, lever, false), "own");
assert.equal(switchSoundFor({ on: "own" }, undefined, false), undefined, "no type, no own off: silent");
assert.equal(switchSoundFor(undefined, { kind: "panel", texture: "x", size: [1, 1, 1] } as PropType, true), undefined);

console.log("switchSounds ok");
