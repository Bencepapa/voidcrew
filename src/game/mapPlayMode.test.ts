import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "./mapFormat";
import { readMapPlayMode, resolveMapPlayMode } from "./mapPlayMode";

const modes = new Map([["point-and-click", { id: 1 }], ["other-mode", { id: 2 }]]);
const overrides = modes.get("other-mode");
assert.equal(resolveMapPlayMode(modes), undefined);
assert.equal(resolveMapPlayMode(modes, "unbundled-mode"), undefined);
assert.equal(resolveMapPlayMode(modes, "point-and-click"), modes.get("point-and-click"));
assert.equal(resolveMapPlayMode(modes, "point-and-click", "unknown"), modes.get("point-and-click"));
assert.equal(resolveMapPlayMode(modes, "point-and-click", "other-mode"), overrides);
assert.equal(resolveMapPlayMode(new Map(), "point-and-click", "other-mode"), undefined);

for (const value of [undefined, null, "", " ", 1, []]) assert.equal(readMapPlayMode(value), undefined);
assert.equal(readMapPlayMode("unbundled-mode"), "unbundled-mode");

// Stub the Vite registries when exercising the editor's actual map store under Node.
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { adoptMapFile, applyEdit, mapFile, mapText, redo, undo } = await import("../editor/mapStore");

const id = "map-play-mode-test";
const file: MapFile = {
  name: "Play mode test",
  deck: 1,
  start: { x: 1, y: 1, facing: "E" },
  layout: ["WWWWW", "W...W", "WWWWW"],
};
const original = adoptMapFile(id, file);
assert.equal(original.playMode, undefined);
const edit = applyEdit(id, draft => Object.assign(draft, { playMode: "unbundled-mode" }));
assert.ok("map" in edit);
assert.equal(edit.map.playMode, "unbundled-mode");
assert.equal(edit.map.structureKey, original.structureKey);
assert.equal(undo(id)?.playMode, undefined);
assert.equal(redo(id)?.playMode, "unbundled-mode");

const editorJson = JSON.parse(mapText(id)!);
const publishedJson = JSON.parse(JSON.stringify(mapFile(id)));
assert.deepEqual(editorJson, publishedJson);
assert.equal(adoptMapFile(id, editorJson).playMode, "unbundled-mode");
applyEdit(id, draft => Object.assign(draft, { playMode: undefined }));
assert.deepEqual(JSON.parse(mapText(id)!), file);
