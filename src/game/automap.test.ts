// Run: npx tsx src/game/automap.test.ts
import assert from "node:assert/strict";
import { decodeExplored, emptyExplored, encodeExplored, exploredRuns, frontierCells, isExplored, revealCells } from "./automap";

{
  // reveal: a new value only when something was new; out-of-map keys are ignored
  const e = emptyExplored(5, 3);
  const a = revealCells(e, ["1,1", "2,1", "9,9", "-1,0", "x,y"])!;
  assert.ok(a);
  assert.equal(isExplored(e, 1, 1), false, "the old one is untouched");
  assert.equal(isExplored(a, 1, 1), true);
  assert.equal(isExplored(a, 2, 1), true);
  assert.equal(isExplored(a, 3, 1), false);
  assert.equal(revealCells(a, ["1,1"]), null);
  assert.deepEqual(exploredRuns(a), [[1, 1, 2]]);
}

{
  // frontier: open unseen cells beside seen open cells; walls and cells beside only seen walls are not
  // map (W wall, . open):   W W W W W
  //                         . . . W .
  //                         W W . W W
  const rows = ["WWWWW", "...W.", "WW.WW"];
  const isWall = (x: number, y: number) => rows[y]?.[x] !== ".";
  const e = revealCells(emptyExplored(5, 3), ["1,1", "3,1"])!;
  assert.deepEqual(frontierCells(e, isWall), [{ x: 0, y: 1 }, { x: 2, y: 1 }]);
}

{
  // save and load: the same bits, and only for a map of the same size
  const e = revealCells(emptyExplored(11, 7), ["0,0", "10,6", "5,3"])!;
  const saved = encodeExplored(e);
  const back = decodeExplored(saved, 11, 7)!;
  assert.deepEqual([...back.bits], [...e.bits]);
  assert.equal(decodeExplored(saved, 12, 7), null);
  assert.equal(decodeExplored("garbage", 11, 7), null);
  assert.equal(decodeExplored(42, 11, 7), null);
}

console.log("automap.test.ts: ok");
