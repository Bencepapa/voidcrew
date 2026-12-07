import * as THREE from "three";
import { ITEM_TYPES } from "../../game/items";
import { PROP_TYPES } from "../../game/props";
import type { GameMap } from "../../game/types";
import { PropBillboard } from "./propBillboard";
import { drawnChain } from "./raycastObjects";

export type AttachmentTarget = { kind: "attachment"; index: number; id: string; item: string };

export function attachmentTarget(map: GameMap, present: ReadonlySet<string> | null, index: number, id: string): AttachmentTarget | undefined {
  if (!present?.has(`${index}:${id}`)) return;
  const spec = map.props?.[index];
  const type = spec && PROP_TYPES[spec.prop];
  const item = type?.kind === "billboard" && type.attachments?.find(att => att.id === id)?.pickup;
  if (item && Object.hasOwn(ITEM_TYPES, item)) return { kind: "attachment", index, id, item };
}

export function attachmentAction({ index, id }: AttachmentTarget) {
  return `attach:${index}:${id}`;
}

export function withinUseCone(relative: THREE.Vector3, forward: THREE.Vector3, reach: number) {
  const ahead = forward.dot(relative);
  const sideways = Math.abs(forward.x * relative.z - forward.z * relative.x);
  return relative.lengthSq() <= reach * reach && ahead > 0 && sideways <= ahead * Math.tan(THREE.MathUtils.degToRad(55));
}

export function nearestAttachmentForUse(
  map: GameMap,
  present: ReadonlySet<string>,
  props: ReadonlyMap<number, THREE.Object3D>,
  camera: THREE.Camera,
  forward: THREE.Vector3,
  reach: number,
  pickAt: (ndc: THREE.Vector2) => AttachmentTarget | undefined,
) {
  const bounds = new THREE.Box3();
  const relative = new THREE.Vector3();
  const candidates: { target: AttachmentTarget; center: THREE.Vector3; size: THREE.Vector3; distanceSq: number }[] = [];
  for (const [index, root] of props) {
    if (!drawnChain(root)) continue;
    for (const mesh of root.children) {
      const id = mesh.userData.attachmentId;
      if (!mesh.visible || typeof id !== "string" || !(mesh instanceof PropBillboard)) continue;
      const target = attachmentTarget(map, present, index, id);
      if (!target) continue;
      mesh.expandBounds(bounds.makeEmpty(), camera);
      const center = bounds.getCenter(new THREE.Vector3());
      if (!withinUseCone(relative.copy(center).sub(camera.position), forward, reach)) continue;
      candidates.push({ target, center, size: bounds.getSize(new THREE.Vector3()), distanceSq: relative.lengthSq() });
    }
  }
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  candidates.sort((a, b) => a.distanceSq - b.distanceSq);
  for (const { target, center, size } of candidates) {
    const width = Math.hypot(size.x, size.z) / 4;
    const vertical = new THREE.Vector3(0, size.y / 4, 0);
    // A cutout sprite can be transparent at its center.
    const points = [center, center.clone().addScaledVector(right, width), center.clone().addScaledVector(right, -width),
      center.clone().add(vertical), center.clone().sub(vertical)];
    if (points.some(point => {
      const { x, y } = point.project(camera);
      const hit = pickAt(new THREE.Vector2(x, y));
      return hit?.index === target.index && hit.id === target.id;
    })) return target;
  }
}
