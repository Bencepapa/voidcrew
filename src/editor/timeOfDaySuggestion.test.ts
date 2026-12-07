import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "../game/mapFormat";
import { dayPhase } from "../game/mapEnvironment";
import { suggestTimeOfDay } from "./timeOfDaySuggestion";

const tip = (skyLightElevation: number, skyLightColor: string, skyLightIntensity: number) =>
  suggestTimeOfDay({ skyLightElevation, skyLightColor, skyLightIntensity });
assert.equal(tip(45, "#8fa8ff", 0.6), "night");
assert.equal(tip(10, "#ff8f5a", 1), "dusk");
assert.equal(tip(75, "#fff4d6", 1.6), "day");
assert.equal(tip(10, "#ff8f5a", 0), undefined);
assert.equal(tip(40, "#a8bcff", 1.6), undefined);

// The editor's map store imports Vite assets, which are absent under Node.
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { adoptMapFile, applyEdit, mapText, undo } = await import("./mapStore");
const { updateProp } = await import("./mapEdits");

const id = "attachment-environment-test";
const file: MapFile = {
  deck: 1,
  name: "Attachment environment test",
  start: { x: 1, y: 1, facing: "E" },
  layout: ["WWWWW", "W...W", "WWWWW"],
  props: [{ prop: "bush2", x: 2, y: 1 }],
};
const oldMap = adoptMapFile(id, file);
assert.equal(oldMap.timeOfDay, undefined);
assert.equal(dayPhase(oldMap), "day");
assert.equal(oldMap.props?.[0].chanceMul, undefined);

const mapPatch = applyEdit(id, (draft) => Object.assign(draft, { timeOfDay: "night" }));
assert.ok("map" in mapPatch);
assert.equal(mapPatch.map.structureKey, oldMap.structureKey);
assert.equal(dayPhase(mapPatch.map), "night");

for (const chanceMul of [0, 2.45, 4]) {
  const propPatch = applyEdit(id, (draft) => updateProp(draft, 0, { chanceMul }));
  assert.ok("map" in propPatch);
  assert.equal(propPatch.map.structureKey, oldMap.structureKey);

  const saved = mapText(id);
  assert.ok(saved);
  const reloaded = adoptMapFile(`${id}-reload`, JSON.parse(saved));
  assert.equal(reloaded.timeOfDay, "night");
  assert.equal(reloaded.props?.[0].chanceMul, chanceMul);
  assert.equal(reloaded.props?.[0].chance, undefined);
  assert.equal(reloaded.structureKey, oldMap.structureKey);
}

applyEdit(id, (draft) => updateProp(draft, 0, { chanceMul: undefined }));
applyEdit(id, (draft) => Object.assign(draft, { timeOfDay: undefined }));
assert.deepEqual(JSON.parse(mapText(id)!), file);
assert.equal(undo(id)?.timeOfDay, "night");
