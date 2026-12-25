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

// a model frame: the file is kept, the opening is defaulted and held within its limits; without one there is neither
const modelled = { ...type, motion: "rise", model: "model.glb" };
assert.deepEqual(readDoorType(modelled), { ...modelled, openingWidth: 0.7, openingHeight: 0.8 });
assert.deepEqual(readDoorType({ ...modelled, openingWidth: 5, openingHeight: 0 }), { ...modelled, openingWidth: 0.95, openingHeight: 0.2 });
assert.equal(readDoorType({ ...modelled, modelYaw: 450 })!.modelYaw, 90);
assert.ok(!("modelYaw" in readDoorType({ ...modelled, modelYaw: 0 })!));
assert.deepEqual(readDoorType({ ...type, motion: "rise", model: "", openingWidth: 0.5 }), { ...type, motion: "rise" });

// a tucked leaf keeps its outer edge at the jamb
for (const [motion, half] of [["slide", 1], ["split", -1], ["split", 1]] as const) {
  const type = { motion, hinge: "left", swingTo: "front", angle: 90, tuck: true } as const;
  const { closedX, openX, openScale = 1 } = doorLeafMotion(type, 0.8, 1, 0.1, half);
  // (where the leaf's outer edge is from the slider's own middle)
  const edge = motion === "slide" ? 0.5 : half * 0.2;
  assert.ok(openScale < 0.1);
  assert.ok(Math.abs(closedX + edge - (openX + edge * openScale)) < 1e-9);
}
