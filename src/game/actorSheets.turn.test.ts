import assert from "node:assert/strict";
import { turnViews } from "./actorSheets";

const cols = (views: { col: number; mirror: boolean }[]) => views.map(v => v.col + (v.mirror ? "m" : ""));
// five views: all the way round and back to the front, mirrored on the other side
assert.deepEqual(cols(turnViews({ cols: 5 })), ["0", "1", "2", "3", "4", "3m", "2m", "1m"]);
// front, side, back: four views 90° apart
assert.deepEqual(cols(turnViews({ cols: 3 })), ["0", "1", "2", "1m"]);
