// Run: npx tsx src/game/flight.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "./mapFormat";
import type { Direction, Vec2 } from "./types";

// (the game's modules read Vite's import.meta.env / import.meta.glob, which plain node lacks: stand-ins are put in their place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("./mapFormat");
const { passage } = await import("./heights");
const { flightLift, flyingPassage } = await import("./flight");
const { ACTOR_TYPES, actorFromSpec, stepActors } = await import("./actors");

type Props = NonNullable<MapFile["props"]>;
// 11 x 9, walls round the edge (and one at 5,1), all open inside
const file = (props: Props): MapFile => ({
  name: "t",
  deck: 1,
  start: { x: 1, y: 7, facing: "E" },
  layout: Array.from({ length: 9 }, (_, y) => Array.from({ length: 11 }, (_, x) =>
    x === 0 || y === 0 || x === 10 || y === 8 || (x === 5 && y === 1) ? "W" : ".").join("")),
  props,
} as unknown as MapFile);
const dirOf = (a: Vec2, b: Vec2): Direction => (b.x > a.x ? "E" : b.x < a.x ? "W" : b.y > a.y ? "S" : "N");
const at = (x: number, y: number) => ({ x, y });
const body = { headroom: 0.3, step: 0.25 };

const map = parseMap("flight", file([
  { prop: "fence_edge", x: 3, y: 3, at: "E" },
  { prop: "medbed1", x: 6, y: 3 },
  { prop: "fence_block", x: 7, y: 5 },
]));
// a ledge: 2,5 is half a wall up; the room is 1 high, except round the fence on the edge (3 high, outdoors)
map.floorHeights[5][2] = 0.5;
map.ceilingHeights[5][2] = 1.5;
map.ceilingHeights[3][3] = 3;
map.ceilingHeights[3][4] = 3;
const walk = (a: Vec2, b: Vec2) => passage(map, a, 0, b, dirOf(a, b), body);
const fly = (a: Vec2, b: Vec2) => flyingPassage(map, a, b, body);

// ---- the bypass: what stops a walker, a flier gets over
assert.equal(walk(at(2, 4), at(2, 5)).kind, "blocked", "a walker can't step up the ledge");
assert.deepEqual(fly(at(2, 4), at(2, 5)), { kind: "walk", y: 0.5 }, "a flier goes up onto it");
assert.deepEqual(fly(at(2, 5), at(2, 6)), { kind: "walk", y: 0 }, "and down off it, no drop");
assert.deepEqual(walk(at(3, 3), at(4, 3)), { kind: "blocked", reason: "prop" });
assert.deepEqual(fly(at(3, 3), at(4, 3)), { kind: "walk", y: 0 }, "over the fence on the edge, room above it");
assert.deepEqual(walk(at(5, 3), at(6, 3)), { kind: "blocked", reason: "prop" });
assert.deepEqual(fly(at(5, 3), at(6, 3)), { kind: "walk", y: 0 }, "over a low prop closing the cell");
// ---- what still stops it
assert.deepEqual(fly(at(4, 1), at(5, 1)), { kind: "blocked", reason: "wall" });
assert.deepEqual(fly(at(6, 5), at(7, 5)), { kind: "blocked", reason: "prop" }, "a fence block up to the ceiling leaves no room");
map.ceilingHeights[5][7] = 3;
assert.deepEqual(fly(at(6, 5), at(7, 5)), { kind: "walk", y: 0 }, "under the open sky it flies over the block");
assert.deepEqual(flyingPassage(map, at(6, 5), at(7, 5), { headroom: 2.5, step: 0.25 }).kind, "blocked", "if it fits up there");
map.ceilingHeights[5][7] = 1;
assert.deepEqual(flyingPassage(map, at(1, 1), at(2, 1), { headroom: 1.2, step: 0.25 }), { kind: "blocked", reason: "low" }, "too big for the room");

// ---- the lift: its elevation, lowered under a low ceiling
assert.equal(flightLift(map, at(1, 1), 0, 0, 0.3), 0, "a walker isn't lifted");
assert.equal(flightLift(map, at(1, 1), 0, 0.5, 0.3), 0.5);
assert.ok(Math.abs(flightLift(map, at(1, 1), 0, 0.9, 0.3) - 0.7) < 1e-9, "its top stays under the ceiling");
assert.equal(flightLift(map, at(1, 1), 0, 0.5, 1.2), 0, "no lower than the floor");

// ---- the AI's pathing uses it: a flier wanders over the ledge and the low prop, a walker never does
ACTOR_TYPES.test_bat = { ...ACTOR_TYPES.wolf1, name: "A bat", height: 0.3, body, elevation: 0.5, passive: { fleeMs: 1, fleeSpeed: 1 } };
ACTOR_TYPES.test_walker = { ...ACTOR_TYPES.test_bat, elevation: undefined };
{
  const reached = (type: string) => {
    const cells = new Set<string>();
    let now = 0;
    let actors = [actorFromSpec(map, { actor: type, cell: at(2, 4), facing: "S", patrol: [] }, 0, now)];
    const party = at(9, 7);
    for (let i = 0; i < 3000; i++) {
      now += 1000;
      actors = stepActors(map, actors, now, party, () => false).actors;
      cells.add(`${actors[0].cell.x},${actors[0].cell.y}`);
    }
    return { cells, actor: actors[0] };
  };
  const bat = reached("test_bat");
  assert.ok(bat.cells.has("2,5"), "the bat got up onto the ledge");
  assert.ok(bat.cells.has("6,3"), "and over the bed");
  assert.ok(!bat.cells.has("7,5") && !bat.cells.has("5,1"), "never into the block or the wall");
  const walker = reached("test_walker");
  assert.ok(!walker.cells.has("2,5") && !walker.cells.has("6,3"));
}
console.log("flight ok");
