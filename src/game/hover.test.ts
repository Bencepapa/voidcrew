// Run: npx tsx src/game/hover.test.ts
import assert from "node:assert/strict";
import { BUILTIN_CREATURES } from "./builtinCreatures";
import { SLOT_OFFSET } from "./cellSlots";
import { FLAP_MS, HOVER_BOB, HOVER_RADIUS, airborne, flightRow, hoverOffset, type HoverActor } from "./hover";
import type { CreatureRest } from "./perchedCreatures";

const alive: HoverActor = { diedAt: null, playingDead: false, inVentUntil: null, rest: undefined };
const rest = (mode: CreatureRest["mode"]): CreatureRest => ({ mode, since: 0, spot: null, poses: ["sit"] });

// up in the air: a flier, alive, off its perch (taking off and flying about count)
{
  const bat = { elevation: 0.8 };
  assert.equal(airborne(bat, alive), true);
  assert.equal(airborne(bat, { ...alive, rest: rest("flying") }), true);
  assert.equal(airborne(bat, { ...alive, rest: rest("startled") }), true);
  assert.equal(airborne(bat, { ...alive, rest: rest("perched") }), false, "on its perch it may keep still");
  assert.equal(airborne(bat, { ...alive, diedAt: 5 }), false);
  assert.equal(airborne(bat, { ...alive, playingDead: true }), false);
  assert.equal(airborne(bat, { ...alive, inVentUntil: 9 }), false);
  assert.equal(airborne({ elevation: 0 }, alive), false, "a walker");
  assert.equal(airborne({}, alive), false);
  assert.equal(airborne(undefined, alive), false);
  // the built-in fliers
  assert.equal(airborne(BUILTIN_CREATURES.raven, alive), true);
  assert.equal(airborne(BUILTIN_CREATURES.butterfly, alive), true);
}

// the drift: bounded, never still, smooth, each its own
{
  // (inside its slot's part of the cell: off the walls, clear of the other flier there)
  assert.ok(SLOT_OFFSET + HOVER_RADIUS < 0.4);
  for (const id of [0, 1, 7, 500003]) {
    let path = 0;
    let prev = hoverOffset(id, 0);
    for (let now = 16; now <= 10000; now += 16) {
      const o = hoverOffset(id, now);
      assert.ok(Math.hypot(o.x, o.z) <= HOVER_RADIUS + 1e-9, `id ${id} stays within its radius`);
      assert.ok(Math.abs(o.y) <= HOVER_BOB + 1e-9);
      const step = Math.hypot(o.x - prev.x, o.z - prev.z);
      assert.ok(step < 0.01, `id ${id} drifts smoothly (no jumps)`);
      path += step;
      prev = o;
    }
    // (over 10 s it covers a good way round: it never hangs still)
    assert.ok(path > HOVER_RADIUS * 4, `id ${id} keeps moving (${path.toFixed(3)})`);
    // and over any half second it has moved
    for (let now = 0; now < 10000; now += 500) {
      const a = hoverOffset(id, now);
      const b = hoverOffset(id, now + 500);
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.005, `id ${id} moves between ${now} and ${now + 500}`);
    }
  }
  const a = hoverOffset(1, 1234);
  const b = hoverOffset(2, 1234);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1e-3, "two fliers don't drift in lockstep");
  assert.ok(Math.hypot(hoverOffset(3, 800, 0.05).x, hoverOffset(3, 800, 0.05).z) <= 0.05 + 1e-9, "a smaller radius");
}

// the flying rows play on the clock, whether it goes anywhere or not
{
  for (const type of [BUILTIN_CREATURES.raven, BUILTIN_CREATURES.butterfly, { walkRows: [4, 5, 6], idleRow: 0 }]) {
    const seen = new Set<number>();
    for (let now = 0; now < FLAP_MS * type.walkRows.length * 2; now += FLAP_MS / 2) seen.add(flightRow(type, 3, now));
    assert.deepEqual([...seen].sort(), [...new Set(type.walkRows)].sort(), "every flying row shows in turn");
    assert.ok(!seen.has(type.idleRow) || type.walkRows.includes(type.idleRow), "not its idle row");
  }
  assert.notEqual(flightRow({ walkRows: [1, 2], idleRow: 0 }, 3, 0), flightRow({ walkRows: [1, 2], idleRow: 0 }, 3, FLAP_MS));
  assert.equal(flightRow({ walkRows: [], idleRow: 7 }, 1, 500), 7);
}

console.log("hover: ok");
