import assert from "node:assert/strict";
import type { CellType } from "../../game/types";
import { reflectionRooms } from "./reflectionRooms";

const cells: CellType[][] = [["floor", "floor", "door", "floor"], ["floor", "floor", "wall", "wall"]];
const map = { width: 4, height: 2, cells, floorHeights: [[0, 0, 0, 0], [0, 0, 0, 0]], ceilingHeights: [[1, 1, 1, 1], [1, 1, 1, 1]] };
const roomAt = reflectionRooms(map, 2);
const left = roomAt(0, 0);
assert.equal(left, roomAt(1, 1));
assert.notEqual(left, roomAt(3, 0));
assert.equal(roomAt(2, 0), undefined);
assert.equal(roomAt(-1, 1), undefined);
assert.deepEqual(left, { origin: [0.5, 1, 0.5], bounds: { min: [-0.5, 0, -0.5], max: [1.5, 2, 1.5] } });
assert.equal(reflectionRooms({ ...map, textures: { ceiling: "sky" } }, 2)(0, 0)?.bounds, undefined);
assert.equal(reflectionRooms({ ...map, floorHeights: [[0, 0, 0, 0], [0, 0.25, 0, 0]] }, 2)(0, 0)?.bounds, undefined);

const tallRoom = {
  ...map,
  floorHeights: [[1, 1, 0, 0], [1, 1, 0, 0]],
  ceilingHeights: [[5, 5, 1, 1], [5, 5, 1, 1]],
};
assert.equal(reflectionRooms(tallRoom, 2)(0, 0)?.origin[1], 6);
assert.deepEqual(reflectionRooms(tallRoom, 2, "low")(0, 0), {
  origin: [0.5, 3, 0.5],
  bounds: { min: [-0.5, 2, -0.5], max: [1.5, 10, 1.5] },
});
const outdoors = { ...tallRoom, textures: { ceiling: "sky" } };
assert.deepEqual(reflectionRooms(outdoors, 2, "low")(0, 0), { origin: [0, 3, 0] });
assert.deepEqual(reflectionRooms(outdoors, 2, "lowSky")(0, 0), { origin: [0, 3, 0] });
assert.equal(reflectionRooms(outdoors, 2, "middle")(0, 0)?.origin[1], 6);
assert.equal(reflectionRooms(tallRoom, 2, "lowSky")(0, 0)?.origin[1], 6);
assert.equal(reflectionRooms({ ...tallRoom, ceilingHeights: [[1.5, 1.5], [1.5, 1.5]] }, 2, "low")(0, 0)?.origin[1], 2.5);

const mixedMap = { ...outdoors, ceilingTextureAt: (x: number) => x === 0 ? undefined : "roof" };
const mixed = reflectionRooms(mixedMap, 2, "lowSky");
assert.deepEqual(mixed(1, 0), { origin: [1, 6, 0] });
assert.deepEqual(mixed(0, 0), { origin: [0, 3, 0] });
assert.equal(mixed(0, 0), mixed(0, 1));
const oldMixed = reflectionRooms(mixedMap, 2);
assert.equal(oldMixed(0, 0), oldMixed(1, 0));

const fromLayout = (layout: string[]) => reflectionRooms({
  width: layout[0].length, height: layout.length,
  cells: layout.map(row => [...row].map((cell): CellType => cell === "W" ? "wall" : "floor")),
  floorHeights: [], ceilingHeights: [],
}, 2);

// A corridor and room connected via a one-cell gap have separate captures.
const cabin = fromLayout(["W.....W", "WWW.WWW", "WW...WW", "WW...WW"]);
assert.equal(cabin(1, 0), cabin(5, 0));
assert.notEqual(cabin(3, 1), cabin(3, 0));
assert.notEqual(cabin(3, 1), cabin(3, 2));
assert.deepEqual(cabin(3, 2)?.origin, [3, 1, 2.5]);

const narrowEdge = fromLayout(["..WW", "....", "WW.."]);
assert.notEqual(narrowEdge(1, 1), narrowEdge(2, 1));

const irregular = ["...", "...", "..W"];
assert.deepEqual(fromLayout(irregular)(2, 0)?.origin, fromLayout(irregular)(0, 2)?.origin);

const long = fromLayout(["............"]);
assert.equal(long(0, 0), long(3, 0));
assert.notEqual(long(3, 0), long(4, 0));
assert.notEqual(long(7, 0), long(8, 0));
assert.equal(long(11, 0)?.bounds, undefined, "a segment boundary is not a physical wall");
const reverse = fromLayout(["............"]);
assert.deepEqual(reverse(11, 0), long(11, 0));
assert.deepEqual(reverse(0, 0), long(0, 0));

const corridorWithWindows = reflectionRooms({
  width: 10, height: 1,
  cells: [Array<CellType>(10).fill("floor")],
  floorHeights: [[0, 0, 0, 0, 0, 0, 0, 0, 0, 1]],
  ceilingHeights: [Array<number>(10).fill(2)],
  windows: [
    { cell: { x: 1, y: 0 }, wall: "N", width: 3, glow: true },
    { cell: { x: 9, y: 0 }, wall: "E", width: 1, glow: true },
  ],
  bridges: [{ cell: { x: 8, y: 0 }, axis: "EW", height: 1 }],
}, 1);
assert.equal(corridorWithWindows(1, 0), corridorWithWindows(3, 0));
assert.deepEqual(corridorWithWindows(1, 0)?.origin, [2, 1, 0]);
assert.equal(corridorWithWindows(8, 0), corridorWithWindows(9, 0));
assert.deepEqual(corridorWithWindows(8, 0)?.origin, [9, 1.5, 0]);
assert.equal(new Set([corridorWithWindows(1, 0), corridorWithWindows(5, 0), corridorWithWindows(9, 0)]).size, 3);
