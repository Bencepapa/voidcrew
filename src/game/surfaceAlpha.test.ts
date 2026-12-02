import assert from "node:assert/strict";
import { register } from "node:module";
import { formatMapJson, scanLayout } from "../editor/mapJson";
import type { MapFile } from "./mapFormat";
import { propBlendsAlpha, readSurfaceAlpha, surfaceAlphaMaterial } from "./surfaceAlpha";

register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("./mapFormat");
const { updateDecal, updateProp } = await import("../editor/mapEdits");
const { propCastsBakedShadow } = await import("../render/bakeOccluders");

const file: MapFile = {
  name: "Alpha", deck: 0, layout: ["WWWW", "W..W", "WWWW"],
  start: { x: 1, y: 1, facing: "E" },
  props: [{ prop: "pine1", x: 1, y: 1 }, { prop: "crate1", x: 2, y: 1 }],
  decals: [{ decal: "test", x: 1, y: 1, surface: "floor", px: 12, py: 14 }],
};
const original = parseMap("alpha", file);
assert.deepEqual(readSurfaceAlpha(original.props![0]), {});
assert.deepEqual(readSurfaceAlpha(original.decals![0]), {});

updateProp(file, 0, { alphaBlend: true, opacity: 0.37 });
updateDecal(file, 0, { alphaBlend: true, opacity: 0 });
const encoded = formatMapJson(file, scanLayout(JSON.stringify(file)));
const saved = JSON.parse(encoded) as MapFile;
assert.deepEqual(saved.props?.[0], file.props?.[0]);
assert.deepEqual(saved.decals?.[0], file.decals?.[0]);
const loaded = parseMap("alpha", saved);
assert.deepEqual(readSurfaceAlpha(loaded.props![0]), { alphaBlend: true, opacity: 0.37 });
assert.deepEqual(readSurfaceAlpha(loaded.decals![0]), { alphaBlend: true, opacity: 0 });
assert.equal(loaded.structureKey, original.structureKey, "alpha edits can be applied in place");
assert(propCastsBakedShadow(original.props![0]));
assert(!propCastsBakedShadow(loaded.props![0]));

assert.deepEqual(readSurfaceAlpha({ opacity: -5 }), { opacity: 0 });
assert.deepEqual(readSurfaceAlpha({ opacity: 5 }), {});
assert.deepEqual(readSurfaceAlpha({ opacity: Number.NaN }), {});
const cutout = { transparent: false, opacity: 1, alphaTest: 0.5, depthWrite: true };
assert.deepEqual(surfaceAlphaMaterial({ opacity: 0.37 }), cutout);
assert.deepEqual(surfaceAlphaMaterial({ alphaBlend: true, opacity: 0.37 }),
  { transparent: true, opacity: 0.37, alphaTest: 0, depthWrite: false });
assert.equal(surfaceAlphaMaterial({ alphaBlend: true }).opacity, 1);
for (const kind of ["panel", "billboard", "cross"] as const) {
  assert(propBlendsAlpha({ alphaBlend: true }, kind));
}
for (const kind of ["box", "prism", "puddle", undefined] as const) {
  assert(!propBlendsAlpha({ alphaBlend: true }, kind));
}
