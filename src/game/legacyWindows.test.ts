import { strict as assert } from "node:assert";
import { migrateLegacyWindows } from "./legacyWindows";

const source = {
  name: "Old map", deck: 0, start: { x: 1, y: 1, facing: "N" as const },
  layout: ["WWWW", "W..W", "W..W", "WWWW"],
  textures: { window: "medwindow1", wall: "medwall1" },
  layers: { floor: { legend: {}, rows: ["....", "....", "....", "...."], default: 1 } },
  faceTextures: [{ x: 2, y: 1, face: "N" as const, texture: "custom", level: 1 }],
  windows: [{ x: 1, y: 1, wall: "N", width: 2 }, { x: 1, y: 2, wall: "W", width: 2 }],
};
const migrated = migrateLegacyWindows(source);
assert.deepEqual(migrated.textures, { wall: "medwall1", sky: "starfield" });
assert.deepEqual(migrated.faceTextures, [
  { x: 2, y: 1, face: "N", level: 1, texture: "custom" },
  { x: 1, y: 1, face: "N", level: 1, texture: "medwindow1_left" },
  { x: 1, y: 2, face: "W", level: 1, texture: "medwindow1_left" },
  { x: 1, y: 1, face: "W", level: 1, texture: "medwindow1_right" },
]);
assert.ok(!Object.hasOwn(migrated, "windows"));
assert.equal(migrateLegacyWindows(migrated), migrated);
assert.equal(source.windows.length, 2);
