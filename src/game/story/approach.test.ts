import assert from "node:assert/strict";
import { approachPath } from "./approach";
import type { GameMap } from "../types";

const map = (rows: string[]) => ({ width: rows[0].length, height: rows.length, cells: rows.map(r => [...r].map(c => c === "#" ? "wall" : "floor")) }) as unknown as GameMap;
const from = { x: 2, y: 2 };
assert.deepEqual(approachPath(map([".....", ".....", "....."]), from, "N"), [{ x: 4, y: 1 }, { x: 3, y: 1 }, { x: 2, y: 1 }], "from the right");
assert.deepEqual(approachPath(map([".....", "...##", "....."]), from, "N"), [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }], "the right walled: from the left");
assert.deepEqual(approachPath(map([".....", "##.##", "....."]), from, "N"), [{ x: 2, y: 1 }], "a corridor: straight there");
