import assert from "node:assert/strict";
import { DOOR_MOTIONS, doorLeafMotion, readDoorType } from "./doorTypes";

const type = { name: "Door", leaf: "door1", frame: "doorframe1", hinge: "left", swingTo: "front", angle: 90 };
for (const motion of DOOR_MOTIONS) {
  const published = readDoorType({ ...type, motion });
  assert.deepEqual(published, { ...type, motion });
  assert.deepEqual(readDoorType(JSON.parse(JSON.stringify(published))), published);
}
assert.equal(readDoorType({ ...type, motion: "invalid" }), undefined);
assert.deepEqual(doorLeafMotion({ motion: "slide", hinge: "left", swingTo: "front", angle: 90 }, 0.8, 1, 0.1),
  { closedX: 0, openX: 0.8, openY: 0, openYaw: 0 });
