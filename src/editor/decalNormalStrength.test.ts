// Run: npx tsx src/editor/decalNormalStrength.test.ts
// A decal's normal strength survives every way it is saved and read back.
import assert from "node:assert/strict";
import { bundledImageOf, readNormalStrength, type BundledImageEntry } from "../game/bundledImages";
import { readBuiltinImage } from "../game/builtinMediaIndex";
import { draftFromPublished } from "./imageDraftLogic";

assert.equal(readNormalStrength(0), 0, "0 (flat) is a setting");
assert.equal(readNormalStrength(2.5), 2.5);
for (const bad of [1, -1, 4, NaN, "2", undefined]) assert.equal(readNormalStrength(bad), undefined);

const entry: BundledImageEntry = { world: "scifi", type: "decal", name: "Hole", width: 8, height: 8, rev: 2, hasNormal: true, normalStrength: 2.5 };
const bundled = bundledImageOf("scifi_decal_0b8c1f6e-1111-4222-8333-444455556666", JSON.parse(JSON.stringify(entry)), "/");
assert.equal(bundled.normalStrength, 2.5, "the bundled catalog");
assert.equal(draftFromPublished(bundled, { png: null }).normalStrength, 2.5, "revising a published decal");
assert.equal("normalStrength" in bundledImageOf("x", { ...entry, normalStrength: 99 }, "/"), false);

const path = (role: string) => `builtin/image/arrow/r1/${role}-${"a".repeat(64)}.png`;
const builtin = readBuiltinImage("arrow", { type: "decal", world: "scifi", name: "arrow", width: 8, height: 8, normalStrength: 0,
  files: { diffuse: path("diffuse"), normal: path("normal") } }, { rev: 1, publishedAt: "2026-12-04T00:00:00.000Z" });
assert.equal(builtin?.normalStrength, 0, "the built-in index");

console.log("decalNormalStrength: ok");
