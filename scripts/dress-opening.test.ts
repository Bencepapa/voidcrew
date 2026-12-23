import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dressOpening, gravePit } from "../src/game/story/openingSet";
import { CEMETERY } from "./dress-opening";

const map = JSON.parse(readFileSync(CEMETERY, "utf8"));
const { floor } = map.layers;
if (!gravePit(map).length) {
  // (the bundled map from before the grave was dug)
  assert.throws(() => dressOpening(map), /grave/);
  floor.legend = { ...floor.legend, z: -0.25 };
  for (const y of [28, 29]) floor.rows[y] = floor.rows[y].slice(0, 29) + "z" + floor.rows[y].slice(30);
}
const [{ x, y }] = gravePit(map);
const dressed = dressOpening(map);
assert.deepEqual(dressed.start, { x, y, facing: "S" });
assert.equal(dressed.timeOfDay, "night");
assert.equal(dressed.props.filter(prop => prop.id?.startsWith("opening-")).length, 4);
assert.deepEqual(dressOpening(dressed), dressed, "a second run changes nothing");
console.log("dress-opening ok");
