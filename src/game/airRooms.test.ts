import { strict as assert } from "node:assert";
import { createAirRooms } from "./airRooms";
import { airWindows } from "./airWindows";
import { register } from "node:module";
import type { MapFile } from "./mapFormat";
import { parseAction } from "./story";

// Map parsing uses the Vite registries in the bundled game.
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
  name: "Air rooms",
  deck: 0,
  layout: ["WWWWW", "W.D.W", "WWWWW"],
  start: { x: 1, y: 1, facing: "E" },
  doors: [{ x: 2, y: 1, facing: "E", kind: "standard", offset: 0.42 }],
  layers: { vacuum: { legend: { "v": 1 }, rows: [".....", "...v.", "....."] } },
  faceTextures: [{ x: 1, y: 1, face: "N", level: 0, texture: "broken_window" }],
};
const left = { x: 1, y: 1 };
const right = { x: 3, y: 1 };
const map = parseMap("air-rooms", file);
const closed = new Set<string>();
const open = new Set(["2,1"]);
const air = createAirRooms();

assert.equal(map.vacuumAt?.(3, 1), true);
assert.equal(map.vacuumAt?.(1, 1), false);
assert.equal(parseMap("air-rooms", { ...file, vacuum: true }).vacuum, true);
air.rebuild(map, closed);
assert.equal(air.airAt(left), 1);
assert.equal(air.airAt(right), 0);
air.rebuild(map, open);
assert.equal(air.airAt(left), 2 / 3, "the edge-mounted door cell belongs to the left compartment");
assert.equal(air.airAt(right), air.airAt(left));
air.rebuild(map, closed);
assert.equal(air.airAt(right), 2 / 3, "closing keeps the mixed air in both compartments");

const glazing = (id: string) => id === "broken_window" ? { skyBehind: true, glass: "broken" as const } : undefined;
const breaches = airWindows(map, glazing);
assert.deepEqual(breaches, [{ cell: left, side: "N", height: 0.5, area: 1, finish: "broken" }]);
air.setBreaches(breaches);
air.tick(1);
assert.ok(air.airAt(left) < 2 / 3);
assert.equal(air.airAt(right), 2 / 3);
assert.equal(air.vents()[0].air, air.airAt(left));
air.tick(10);
assert.equal(air.airAt(left), 0);
assert.deepEqual(air.vents(), []);
assert.ok(air.vacuumCells().some(c => c.x === left.x && c.y === left.y));

air.rebuild({ ...map, airSupply: true }, closed);
air.setBreaches(breaches);
air.tick(5);
assert.equal(air.airAt(left), 0, "the supply can't fill a room with an open breach");
air.setBreaches([]);
air.tick(10);
assert.ok(air.airAt(left) > 0 && air.airAt(left) < 1);
air.tick(30);
assert.equal(air.airAt(left), 1);
assert.deepEqual(air.vacuumCells(), []);

const wideBreach = createAirRooms();
wideBreach.rebuild(map, closed);
wideBreach.setBreaches([breaches[0], { ...breaches[0], side: "W" }]);
wideBreach.tick(1);
const smallBreach = createAirRooms();
smallBreach.rebuild(map, closed);
smallBreach.setBreaches(breaches);
smallBreach.tick(1);
assert.ok(wideBreach.airAt(left) < smallBreach.airAt(left));
assert.deepEqual(parseAction("break-glass: 13, 1, n"), { kind: "break-glass", cell: { x: 13, y: 1 }, side: "N" });
assert.deepEqual(parseAction("seal-breach:13,1,N"), { kind: "seal-breach", cell: { x: 13, y: 1 }, side: "N" });
assert.equal(parseAction("break-glass:13,1"), null);
assert.equal(parseAction("seal-breach:13,1,X"), null);
console.log("airRooms: ok");
