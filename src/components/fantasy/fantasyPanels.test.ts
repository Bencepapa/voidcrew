// Run: npx tsx src/components/fantasy/fantasyPanels.test.ts
import assert from "node:assert/strict";
import { closeExtra, initialPanels, openLeft, openRight } from "./fantasyPanels";

// full: nothing slides
{
  const p = initialPanels("full");
  assert.equal(openLeft(p, "full", "bag", "spells"), p);
  assert.equal(openRight(p, "full", "spells"), p);
}

// compact: one side at a time, a click on the view closes all; the backpack opens beside the crew
{
  let p = initialPanels("compact");
  assert.deepEqual(p, { left: false, right: false, side: "right" });
  p = openLeft(p, "compact", "spells", "spells");
  assert.deepEqual(p, { left: true, right: false, side: "left" });
  p = openRight(p, "compact", "spells");
  assert.deepEqual(p, { left: false, right: true, side: "right" });
  p = openLeft(p, "compact", "bag", "spells");
  assert.deepEqual(p, { left: true, right: true, side: "right" });
  p = openLeft(p, "compact", "bag", "bag");
  assert.deepEqual(p, { left: false, right: true, side: "right" }, "the same mode again closes it");
  p = closeExtra(p, "compact");
  assert.deepEqual(p, { left: false, right: false, side: "right" });
}

// dock: the crew stays open; closing the left brings the crew back; a view click closes the extra one
{
  let p = initialPanels("dock");
  assert.deepEqual(p, { left: false, right: true, side: "right" });
  p = openLeft(p, "dock", "journal", "spells");
  assert.deepEqual(p, { left: true, right: false, side: "left" });
  assert.equal(closeExtra(p, "dock"), p, "the docked one stays");
  p = openLeft(p, "dock", "journal", "journal");
  assert.deepEqual(p, { left: false, right: true, side: "right" });
  p = openLeft(p, "dock", "bag", "journal");
  assert.deepEqual(p, { left: true, right: true, side: "right" });
  assert.deepEqual(closeExtra(p, "dock"), { left: false, right: true, side: "right" });
}

console.log("fantasyPanels: ok");
