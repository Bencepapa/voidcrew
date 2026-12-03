import assert from "node:assert/strict";
import {
  builtinAssetRevision, builtinFilePath, builtinTexturePaths, builtinTextureSource, emptyBuiltinIndex,
  latestBuiltinRevision, mergeBuiltinIndex, parseBuiltinIndex, type BuiltinTexture,
} from "./builtinTextureIndex";

const base = { hash: "base", changedAt: "2026-12-03T00:00:00Z" };
const publishedAt = "2026-12-04T00:00:00Z";
const diffuse = builtinFilePath("floor1", 1, "diffuse", "f".repeat(64));
const entry: BuiltinTexture = {
  rev: 1, label: "Stone", kind: ["floor", "wall"], publishedAt, pixelArt: false, smooth: true,
  accent: { hue: 90 }, grateLevels: 1, files: { diffuse },
  tuning: {
    normal: 0.5, relief: 0.2, rough: 1.5, metal: 0, reliefZero: 0.2, roomReflection: false,
    reliefSeamWidth: 0.1, reliefSeamDepth: "average", footstepSound: "scifi_sound_01234567-abcd-0123-abcd-0123456789ab",
  },
};
const index = mergeBuiltinIndex(emptyBuiltinIndex(), "floor1", entry);
assert.deepEqual(parseBuiltinIndex(JSON.parse(JSON.stringify(index)), 1), index);
assert.throws(() => parseBuiltinIndex({ ...index, textures: { floor1: { ...entry, files: { diffuse: "../../outside.png" } } } }, 1));
assert.throws(() => parseBuiltinIndex(index, 2));
assert.equal(latestBuiltinRevision(["r2.json", "r9.json", "r10.json", "r01.json", "r500.txt"].map(name => ({ name }))), 10);

const snapshot = { indexRev: 1, textures: { floor1: { ...entry, baseHash: base.hash } } };
assert.equal(builtinTextureSource("floor1", base, snapshot)?.entry, snapshot.textures.floor1);
assert.equal(builtinTextureSource("floor1", { ...base, hash: "different" }, snapshot), undefined);
assert.equal(builtinTextureSource("floor1", { ...base, hash: "different" }, snapshot, index), undefined);
assert.equal(builtinTextureSource("floor1", { ...base, changedAt: publishedAt }, snapshot, index), undefined);
assert.equal(builtinTextureSource("floor1", base, snapshot, emptyBuiltinIndex())?.entry, snapshot.textures.floor1);
const updated = mergeBuiltinIndex(index, "floor1", { ...entry, label: "New stone" });
assert.equal(builtinTextureSource("floor1", base, snapshot, updated)?.entry.label, "New stone");
assert.equal(builtinTextureSource("floor1", base, snapshot, updated)?.local, snapshot.textures.floor1);
const restored = mergeBuiltinIndex(updated, "floor1");
assert.equal(builtinTextureSource("floor1", base, snapshot, restored), undefined);
assert.equal(builtinAssetRevision(restored, "floor1"), 3);
const paths = builtinTexturePaths(entry, (_role, file) => "/" + file, "/");
assert.equal(paths.diffuse, "/" + diffuse);
assert.equal(paths.depth, "/textures/flat/depth.png");
assert.equal(paths.grateLevels, 1);
