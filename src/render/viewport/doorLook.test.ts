import assert from "node:assert/strict";
import type { DoorType } from "../../game/doorTypes";
import type { DoorSpec } from "../../game/types";
import type { TextureSetId } from "../textureSets";
import { DOOR_FRAME_SET, DOOR_PANEL_SETS, doorLook } from "./doorLook";

const ids = ["own1", "leaf1", "frame1", "deckdoor", "decklift", "deckframe"];
const known = (id: string | undefined): id is TextureSetId => !!id && ids.includes(id);
const spec: DoorSpec = { cell: { x: 0, y: 0 }, kind: "standard", facing: "N" };
const type: DoorType = { name: "Gate", leaf: "leaf1", frame: "frame1", motion: "swing", hinge: "right", swingTo: "back", angle: 80, model: "gate.glb" };
const deck = { door: "deckdoor", liftDoor: "decklift", doorFrame: "deckframe" };

const plain = doorLook(spec, undefined, undefined, known);
assert.deepEqual([plain.frame, plain.leaf, plain.motion.motion], [DOOR_FRAME_SET, DOOR_PANEL_SETS.standard, "rise"]);
assert.deepEqual([doorLook(spec, undefined, deck, known).frame, doorLook(spec, undefined, deck, known).leaf], ["deckframe", "deckdoor"]);
assert.equal(doorLook({ ...spec, kind: "lift" }, undefined, deck, known).leaf, "decklift");

const typed = doorLook(spec, type, deck, known);
assert.deepEqual([typed.frame, typed.leaf, typed.motion.motion, typed.model?.model], ["frame1", "leaf1", "swing", "gate.glb"]);
// a texture of the type's that is not there
assert.equal(doorLook(spec, { ...type, leaf: "gone" }, deck, known).leaf, "deckdoor");
assert.equal(doorLook(spec, { ...type, frame: "gone" }, deck, known).frame, DOOR_FRAME_SET);

const own = doorLook({ ...spec, leafTexture: "own1", frameTexture: "own1" }, type, deck, known);
assert.deepEqual([own.frame, own.leaf, own.model], ["own1", "own1", undefined]);
// (an own frame that is not there does not hide the model)
assert.equal(doorLook({ ...spec, frameTexture: "gone" }, type, deck, known).model?.model, "gate.glb");
