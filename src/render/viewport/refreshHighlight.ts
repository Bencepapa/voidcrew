// The debug view "show refreshes" in the scene: what was just taken over in place lights up for a moment - an outline
// round a prop, an NPC or an item, a green tint over the walls whose texture changed.
import * as THREE from "three";

const SHOWN_MS = 1800;
const MAX_TINTED = 600;
const COLOR = 0x4dff88;

const shownInTree = (object: THREE.Object3D) => {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible) return false;
  return true;
};

export function createRefreshHighlight(scene: THREE.Scene) {
  const line = new THREE.LineBasicMaterial({ color: COLOR, depthTest: false, transparent: true, fog: false });
  const tint = new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0.35, depthWrite: false, fog: false,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const live = new Map<THREE.Group, { timer: ReturnType<typeof setTimeout>; geometries: THREE.BufferGeometry[] }>();

  function remove(group: THREE.Group) {
    const entry = live.get(group);
    if (!entry) return;
    clearTimeout(entry.timer);
    for (const geometry of entry.geometries) geometry.dispose();
    scene.remove(group);
    live.delete(group);
  }

  function show(objects: Iterable<THREE.Object3D>, surfaces: Iterable<THREE.Mesh> = []) {
    const group = new THREE.Group();
    group.name = "refreshHighlight";
    const geometries: THREE.BufferGeometry[] = [];
    for (const object of objects) {
      object.updateWorldMatrix(true, true);
      const bounds = new THREE.Box3().setFromObject(object);
      if (bounds.isEmpty()) continue;
      const box = new THREE.BoxGeometry(...bounds.getSize(new THREE.Vector3()).addScalar(0.03).toArray());
      const edges = new THREE.EdgesGeometry(box);
      box.dispose();
      geometries.push(edges);
      const outline = new THREE.LineSegments(edges, line);
      bounds.getCenter(outline.position);
      outline.renderOrder = 20;
      group.add(outline);
    }
    let tinted = 0;
    for (const surface of surfaces) {
      if (!shownInTree(surface) || (surface as THREE.InstancedMesh).isInstancedMesh) continue;
      if (++tinted > MAX_TINTED) break;
      const cover = new THREE.Mesh(surface.geometry, tint);
      cover.matrixAutoUpdate = false;
      cover.matrix.copy(surface.matrixWorld);
      group.add(cover);
    }
    if (!group.children.length) return;
    // (nothing to pick or aim at)
    for (const child of group.children) child.raycast = () => {};
    scene.add(group);
    group.updateMatrixWorld(true);
    live.set(group, { geometries, timer: setTimeout(() => remove(group), SHOWN_MS) });
  }

  function dispose() {
    for (const group of [...live.keys()]) remove(group);
    line.dispose();
    tint.dispose();
  }

  return { show, dispose };
}
