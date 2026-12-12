import * as THREE from "three";
import type { WindowFace } from "../../game/windowGlass";
import { DIR_VECTOR } from "../../game/movement";

const collisionMaterial = new THREE.MeshBasicMaterial();
const modes = new WeakMap<THREE.Raycaster, "shot" | "editor">();

export function withWindowRay<T>(ray: THREE.Raycaster, mode: "shot" | "editor", intersect: () => T): T {
  modes.set(ray, mode);
  try {
    return intersect();
  } finally {
    modes.delete(ray);
  }
}

export function attachWindowRaycast(
  pane: THREE.Mesh<THREE.PlaneGeometry>, face: WindowFace, isOpening: (u: number, row: number) => boolean,
  rows: readonly [number, number], depth: number, intact: () => boolean,
) {
  // The rendered sky sits behind the relief. Test the opening at the wall plane,
  // just ahead of a flat wall mesh whose default raycast ignores texture alpha.
  const collision = new THREE.Mesh(pane.geometry, collisionMaterial);
  const offset = DIR_VECTOR[face.side];
  collision.position.copy(pane.position);
  collision.position.x -= offset.x * (depth + 0.001);
  collision.position.z -= offset.y * (depth + 0.001);
  collision.rotation.copy(pane.rotation);
  collision.updateMatrix();
  pane.userData.windowFace = face;
  const intersections: THREE.Intersection[] = [];
  pane.raycast = (ray, hits) => {
    const mode = modes.get(ray);
    if (!mode || (mode === "shot" && !intact())) return;
    collision.matrixWorld.multiplyMatrices(pane.parent!.matrixWorld, collision.matrix);
    collision.raycast(ray, intersections);
    for (const hit of intersections) {
      if (!hit.uv) continue;
      const row = rows[0] + (1 - hit.uv.y) * (rows[1] - rows[0]);
      if (isOpening(hit.uv.x, row)) hits.push({ ...hit, object: pane });
    }
    intersections.length = 0;
  };
}
