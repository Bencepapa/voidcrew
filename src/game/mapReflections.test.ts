import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "./mapFormat";

// Supply the Vite metadata used by the map format's dependencies.
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("./mapFormat");

const file: MapFile = {
  name: "Reflections",
  deck: 0,
  layout: ["."],
  start: { x: 0, y: 0, facing: "N" },
};

const legacy = parseMap("reflections", file);
assert.equal(legacy.roomReflections, undefined);
assert.equal(legacy.surfaceSsr, false);

for (const roomReflections of [false, true]) {
  for (const surfaceSsr of [false, true]) {
    const saved: MapFile = JSON.parse(JSON.stringify({ ...file, roomReflections, surfaceSsr }));
    const map = parseMap("reflections", saved);
    assert.equal(map.roomReflections, roomReflections);
    assert.equal(map.surfaceSsr, surfaceSsr);
    assert.equal(map.structureKey, legacy.structureKey);
  }
}
