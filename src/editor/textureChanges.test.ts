import assert from "node:assert/strict";
import type { TextureSetPaths } from "../render/textureSets";
import type { TextureTuning } from "../render/textureTuning";
import { sceneTextureKeys, textureChanges } from "./textureChanges";

const set = (rev: number, extra: Partial<TextureSetPaths> = {}): TextureSetPaths => ({
  kind: "wall", label: "Stone", diffuse: `r${rev}/diffuse.png`, normal: `r${rev}/normal.png`, depth: `r${rev}/depth.png`, pixelArt: true, ...extra,
});
const keys = (sets: Record<string, TextureSetPaths>, tuning: Record<string, TextureTuning> = {}) =>
  sceneTextureKeys(sets, id => id !== "skipped", id => tuning[id]);
const base = keys({ a: set(1), b: set(1), skipped: set(1) });

assert.deepEqual([...base.keys()], ["a", "b"]);
assert.deepEqual(textureChanges(base, keys({ a: set(1, { label: "Renamed", smooth: false }), b: set(1) })), { build: [], look: [] }, "a name is not in the scene");
assert.deepEqual(textureChanges(base, keys({ a: set(2), b: set(1) })), { build: ["a"], look: [] });
assert.deepEqual(textureChanges(base, keys({ a: set(1), c: set(1) })), { build: ["c", "b"], look: [] }, "added and removed");
assert.deepEqual(textureChanges(base, keys({ a: set(1), b: set(1) }, { a: { normal: 0.5, rough: 2 } })), { build: [], look: ["a"] });
assert.deepEqual(textureChanges(base, keys({ a: set(1), b: set(1) }, { a: { relief: 0.5, normal: 2 } })), { build: ["a"], look: [] }, "relief is geometry");
assert.deepEqual(textureChanges(base, keys({ a: set(1), b: set(1) }, { a: { footstepSound: "x" } })), { build: [], look: [] });
