import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { builtinTextureHash, updateBuiltinLedger } from "./builtinLedgerHash";
import { builtinActorFilesPath, builtinImagesPath, readBuiltinInventory, readBuiltinLedger } from "./builtinLedger";
import type { TextureSetPaths } from "../src/render/textureSets";

const paths: TextureSetPaths = {
  label: "Window", kind: "window", diffuse: "/textures/x/diffuse.png", normal: "/textures/x/normal.png",
  depth: "/textures/x/depth.png", pixelArt: true, accent: { hue: 90, range: 3 },
};
const bytes = (path: string) => Buffer.from(path);
const original = builtinTextureHash(paths, { relief: 0.5, normal: 0.6 }, bytes);
assert.equal(builtinTextureHash({ ...paths, accent: { range: 3, hue: 90 } }, { normal: 0.6, relief: 0.5 }, bytes), original);
assert.notEqual(builtinTextureHash({ ...paths, label: "Door" }, { normal: 0.6, relief: 0.5 }, bytes), original);
assert.notEqual(builtinTextureHash(paths, { normal: 0.6 }, bytes), original);
assert.notEqual(builtinTextureHash(paths, { normal: 0.6, relief: 0.5 }, path => bytes(path + ".")), original);
assert.deepEqual(updateBuiltinLedger({ a: original, b: "changed" }, { a: { hash: original, changedAt: "then" } }, "now"), {
  a: { hash: original, changedAt: "then" }, b: { hash: "changed", changedAt: "now" },
});

const ledger = readBuiltinLedger(process.cwd());
const { hashes, images, actorFiles } = await readBuiltinInventory(process.cwd());
const commonKeys = [...Object.keys(hashes)].filter(id => id.startsWith("common:src/"));
for (const folder of ["dialogues", "shops"]) {
  assert.ok(commonKeys.some(id => id.startsWith(`common:src/${folder}/`)), "The dialogue, shop and story files must be in the built-in ledger inventory.");
}
assert.ok(commonKeys.every(id => ledger[id]?.hash === hashes[id]), "Run npm run builtin:ledger for the common (dialogue/shop/story) files.");
const stale = [...new Set([...Object.keys(ledger), ...Object.keys(hashes)])].filter(id => ledger[id]?.hash !== hashes[id]);
assert.deepEqual(stale, [], `Stale built-in asset ledger for: ${stale.join(", ")}. Run npm run builtin:ledger and include src/game/builtinLedger.json.`);
assert.deepEqual(JSON.parse(readFileSync(builtinActorFilesPath, "utf8")), actorFiles, "Run npm run builtin:ledger to regenerate the built-in NPC file catalog.");
assert.deepEqual(JSON.parse(readFileSync(builtinImagesPath, "utf8")), images, "Run npm run builtin:ledger to regenerate the built-in image catalog.");
