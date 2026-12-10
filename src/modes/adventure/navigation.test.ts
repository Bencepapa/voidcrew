// Run: npx tsx src/modes/adventure/navigation.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "../../game/mapFormat";

// (stand-ins for Vite's import.meta.env / import.meta.glob, which plain node lacks)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("../../game/mapFormat");
const { spotBlocked } = await import("../../game/freeMovement");
const { findPath } = await import("./navigation");
const { resumeAdventurePose, spawnAdventurePose } = await import("./adventurePose");

const doors = { isOpen: () => false };
const map = parseMap("t", {
  name: "t",
  deck: 1,
  start: { x: 1, y: 1, facing: "E" },
  // a wall with a way round at the bottom, and a sealed room on the right
  layout: [
    "WWWWWWWWWWW",
    "W...W..W..W",
    "W...W..W..W",
    "W...W..W..W",
    "W......W..W",
    "WWWWWWWWWWW",
  ],
} as unknown as MapFile);

const from = { x: 1, z: 1 };
const round = findPath(map, from, { x: 6, z: 1 }, doors);
assert.equal(round.reached, true);
assert.deepEqual(round.points.at(-1), { x: 6, z: 1 });
assert.ok(round.points.some((p) => p.z > 3), "goes round the wall's end");
let at = from;
for (const p of round.points) {
  for (let k = 0; k <= 20; k++) assert.equal(spotBlocked(map, at.x + ((p.x - at.x) * k) / 20, at.z + ((p.z - at.z) * k) / 20, 0, doors), false);
  at = p;
}

// open floor: one straight leg
assert.equal(findPath(map, from, { x: 3, z: 3 }, doors).points.length, 1);

// sealed off: as near as one can get, and says it didn't get there
const sealed = findPath(map, from, { x: 8, z: 2 }, doors);
assert.equal(sealed.reached, false);
assert.ok(sealed.points.at(-1)!.x > 6 && sealed.points.at(-1)!.x < 6.5);

const spawn = spawnAdventurePose(map, doors);
assert.ok(spawn.x > 4, "spawns ahead of the start, on the far side of the opening");
const parked = { x: 2.98, z: 2.2, y: 0, yaw: 2, fallSpeed: 0 };
assert.deepEqual(resumeAdventurePose(map, parked, doors), parked, "keeps the continuous pose when the editor leaves room");

const edited = {
  ...map,
  cells: map.cells.map((row, y) => row.map((cell, x) => (
    x === 3 && y >= 1 && y <= 4 ? "wall" as const : cell
  ))),
};
const relocated = resumeAdventurePose(edited, parked, doors);
assert.equal(relocated.yaw, parked.yaw);
assert.equal(spotBlocked(edited, relocated.x, relocated.z, relocated.y, doors), false);
assert.ok(relocated.x < 2.5 && Math.abs(relocated.z - parked.z) <= 1 / 8, "resumes at the nearest open side of the new wall");
assert.equal(findPath(edited, relocated, { x: 6, z: 2 }, doors).reached, false, "an unsaved partition blocks the route");

console.log("navigation ok");
