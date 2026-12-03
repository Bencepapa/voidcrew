// Run: npx tsx src/editor/faceStorey.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "../game/mapFormat";
// (the editor's modules read the game's props, which read Vite's import.meta.glob: a stand-in is put in its place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("../game/mapFormat");
const { paintFace, fill } = await import("./mapEdits");
const { storeyAt, wallFaceSpans } = await import("../game/mapGeometry");

const file = { layout: ["WWW", "W.W", "WWW"], start: { x: 1, y: 1, facing: "N" }, layers: { ceiling: { legend: {}, default: 2, rows: ["...", "...", "..."] } } } as unknown as MapFile;
const cell = { x: 1, y: 1 };
paintFace(file, cell, "N", "whole");
paintFace(file, cell, "N", "upper", 1);
let map = parseMap("test", file);
assert.equal(map.faceTextureAt!(1, 1, "N"), "whole");
assert.equal(map.faceLevelTextureAt!(1, 1, "N", 1), "upper");
assert.equal(map.faceLevelTextureAt!(1, 1, "N", 0), undefined);
const spans = wallFaceSpans(map, cell, "N");
assert.equal(storeyAt(spans, 0.4), 0);
assert.equal(storeyAt(spans, 1.6), 1);
assert.equal(storeyAt(spans, 2), 1);
// back to the side's texture
paintFace(file, cell, "N", null, 1);
assert.deepEqual(file.faceTextures, [{ x: 1, y: 1, face: "N", texture: "whole" }]);
// painting the whole side takes the storeys with it
paintFace(file, cell, "N", "upper", 1);
paintFace(file, cell, "N", "new");
assert.deepEqual(file.faceTextures, [{ x: 1, y: 1, face: "N", texture: "new" }]);
paintFace(file, cell, "N", "upper", 1);
map = parseMap("test", file);
assert.equal(map.faceLevels!.length, 1);
fill(file, cell);
assert.equal(file.faceTextures, undefined);
console.log("faceStorey ok");
