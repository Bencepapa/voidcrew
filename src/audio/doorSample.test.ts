// Run: npx tsx src/audio/doorSample.test.ts
import assert from "node:assert/strict";
import { DOOR_SOUND_LEVEL, DOOR_SOUND_RANGE, doorSampleState } from "./doorSample";
import { MUFFLE_CUTOFFS } from "./soundField";

// the listener in a cell, facing north (-z)
const listener = { x: 2, y: 0.5, z: 2, fx: 0, fz: -1 };
const clear = () => false;

// a door straight ahead, a cell off: as loud as a door gets, on neither side, not dulled, with the room's echo
{
  const state = doorSampleState({ x: 2, y: 0.5, z: 1 }, listener, clear, 0.3);
  assert.ok(state);
  assert.equal(state.level, DOOR_SOUND_LEVEL);
  assert.equal(state.pan, 0);
  assert.equal(state.cutoff, MUFFLE_CUTOFFS[0]);
  assert.equal(state.wallGain, 1);
  assert.ok((state.send ?? 0) > 0, "it echoes in the listener's room");
  assert.equal(state.x, 2);
  assert.equal(state.z, 1, "it is heard from the door's cell");
}

// a wall between the door and the listener: half as loud for the distance, and dulled like any sound through a wall
{
  const state = doorSampleState({ x: 2, y: 0.5, z: 0 }, listener, (x, y) => x === 2 && y === 1, 0)!;
  assert.ok(state);
  assert.equal(state.level, DOOR_SOUND_LEVEL * 0.5);
  assert.equal(state.cutoff, MUFFLE_CUTOFFS[1]);
  assert.equal(state.wallGain, 0.5);
}

// (the door's own cell, shut, is where the sound comes from: it is not a wall in the way)
{
  const state = doorSampleState({ x: 2, y: 0.5, z: 1 }, listener, (x, y) => x === 2 && y === 1, 0)!;
  assert.ok(state);
  assert.equal(state.wallGain, 1);
  assert.equal(state.cutoff, MUFFLE_CUTOFFS[0]);
}

// a door to the listener's right is heard on the right, one to the left on the left
{
  const right = doorSampleState({ x: 3, y: 0.5, z: 2 }, listener, clear, 0)!;
  const left = doorSampleState({ x: 1, y: 0.5, z: 2 }, listener, clear, 0)!;
  assert.ok(right.pan > 0 && left.pan < 0);
  assert.equal(right.pan, -left.pan);
}

// out of range: nothing to play
assert.equal(doorSampleState({ x: 2, y: 0.5, z: 2 - DOOR_SOUND_RANGE }, listener, clear, 0), null);
assert.equal(doorSampleState({ x: 40, y: 0.5, z: 40 }, listener, clear, 0), null);

console.log("doorSample.test: ok");
