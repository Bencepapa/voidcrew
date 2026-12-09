// Run: npx tsx src/game/readLightning.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";

// (the map reader pulls in the game's props, which read Vite's import.meta.glob: a stand-in is put in its place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { readLightning } = await import("./mapFormat");

// the map's lightning brightness: kept within 0.25..4, the default 1 is not stored
assert.deepEqual(readLightning({ brightness: 2 }), { brightness: 2 });
assert.deepEqual(readLightning({ brightness: 99 }), { brightness: 4 });
assert.deepEqual(readLightning({ brightness: 0 }), { brightness: 0.25 });
assert.equal(readLightning({ brightness: 1 }), undefined);
assert.equal(readLightning({ brightness: "x" }), undefined);
assert.deepEqual(readLightning({ frequency: "rare", brightness: 1.5 }), { frequency: "rare", brightness: 1.5 });
console.log("readLightning ok");