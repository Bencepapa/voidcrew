import assert from "node:assert/strict";
import * as THREE from "three";
import { DIR_VECTOR } from "../../game/movement";
import { WALL_ROTATION } from "../surfaces";
import { attachWindowRaycast, withWindowRay } from "./windowRaycast";

for (const side of ["N", "E", "S", "W"] as const) {
  const offset = DIR_VECTOR[side];
  const group = new THREE.Group();
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
  pane.position.set(offset.x * 0.6, 0.5, offset.y * 0.6);
  pane.rotation.y = WALL_ROTATION[side];
  const face = { cell: { x: 0, y: 0 }, side };
  let intact = true;
  attachWindowRaycast(pane, face, (u, row) => u > 0.5 && row < 0.4, [0.25, 0.75], 0.1, () => intact);
  group.add(pane);
  group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const hitsAt = (u: number, y: number, mode: "shot" | "editor" | "normal") => {
    ray.set(new THREE.Vector3(-offset.y * (u - 0.5), y, offset.x * (u - 0.5)), new THREE.Vector3(offset.x, 0, offset.y));
    const hit = () => ray.intersectObject(group)[0];
    return mode === "normal" ? hit() : withWindowRay(ray, mode, hit);
  };
  assert.equal(hitsAt(0.7, 0.9, "shot")?.object.userData.windowFace, face);
  assert.equal(hitsAt(0.3, 0.9, "shot"), undefined, "the opaque frame");
  assert.equal(hitsAt(0.7, 0.5, "shot"), undefined, "UV respects the cropped panel rows");
  assert.equal(hitsAt(0.7, 0.9, "normal"), undefined, "ordinary rays retain their behavior");
  intact = false;
  assert.equal(hitsAt(0.7, 0.9, "shot"), undefined);
  assert.equal(hitsAt(0.7, 0.9, "editor")?.object.userData.windowFace, face);
}
