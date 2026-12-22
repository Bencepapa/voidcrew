// A GLB made into a door frame: which way it has to be turned, and the doorway found in it.
import * as THREE from "three";
import { DOOR_OPENING, type DoorType } from "../game/doorTypes";
import { findDoorOpening } from "../game/doorOpening";
import type { WorldId } from "../game/worlds";
import { buildModelObject, readModelBytes } from "../render/viewport/propModelAsset";
import { DEFAULT_SETTINGS } from "../render/viewport/settings";
import { saveDraftModel } from "./propModelStore";
import { createDoorDraft, saveDoorDraft } from "./sharedDoorTypes";

type Fit = Pick<DoorType, "modelYaw" | "openingWidth" | "openingHeight">;

async function measure(ref: string, yaw: number) {
  const wall = DEFAULT_SETTINGS.wallHeight;
  const { object, materials } = await buildModelObject(ref, [1, wall, 1], yaw);
  object.updateMatrixWorld(true);
  const corners: number[] = [];
  const at = new THREE.Vector3();
  object.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const { index, attributes: { position } } = child.geometry as THREE.BufferGeometry;
    const count = index?.count ?? position.count;
    for (let i = 0; i < count - (count % 3); i++) {
      at.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(child.matrixWorld);
      corners.push(at.x, at.y, at.z);
    }
  });
  for (const material of materials) material.dispose();
  return findDoorOpening(corners, wall);
}

/** Its doorway, looked for from the front and from the side; `found` is false when it has none (a slab, a plain object). */
export async function fitDoorModel(ref: string, yaws: readonly number[] = [0, 90]): Promise<{ found: boolean; fit: Fit }> {
  for (const yaw of yaws) {
    const opening = await measure(ref, yaw);
    if (!opening) continue;
    const held = (value: number) => Math.round(Math.max(DOOR_OPENING.min, Math.min(DOOR_OPENING.max, value)) * 100) / 100;
    return { found: true, fit: { modelYaw: yaw || undefined, openingWidth: held(opening.width), openingHeight: held(opening.height) } };
  }
  return { found: false, fit: { modelYaw: yaws[0] || undefined, openingWidth: DOOR_OPENING.width, openingHeight: DOOR_OPENING.height } };
}

/** The frame fields of a door type for a model that is in use elsewhere (a 3D prop's), with its own copy of the file. */
export async function frameFromModel(ref: string): Promise<Partial<DoorType>> {
  const model = await saveDraftModel(await readModelBytes(ref));
  return { model, ...(await fitDoorModel(model)).fit };
}

/** A new door type whose frame is this model. Answers its id. */
export async function createDoorFromModel(world: WorldId, name: string, ref: string): Promise<string> {
  const frame = await frameFromModel(ref);
  const draft = createDoorDraft(world);
  saveDoorDraft({ ...draft, definition: { ...draft.definition, name, ...frame } });
  return draft.id;
}
