import { Box3, Group, InstancedMesh, LOD, Matrix4, Mesh, NoBlending, NormalBlending, Vector3, type Object3D, type PerspectiveCamera, type Scene } from "three";

type Member = { model: Mesh | LOD; levels: Mesh[] };
type Bucket = {
  members: Member[];
  visible: Member[];
  draws: InstancedMesh[];
  origins: Box3;
  distances: number[];
};
type Options = {
  include?: (root: Object3D, index: number) => boolean;
  uploadEveryFrame?: boolean;
};

const mirrorX = new Matrix4().makeScale(-1, 1, 1);
const materialsOf = (mesh: Mesh) => Array.isArray(mesh.material) ? mesh.material : [mesh.material];

function canInstance(mesh: Object3D): mesh is Mesh {
  return mesh instanceof Mesh && Object.getPrototypeOf(mesh) === Mesh.prototype && !mesh.morphTargetInfluences &&
    materialsOf(mesh).every(material => !material.transparent && material.depthWrite && material.visible &&
      (material.blending === NoBlending || material.blending === NormalBlending) &&
      !("transmission" in material && Number(material.transmission) > 0));
}

function visibleInTree(object: Object3D) {
  for (let node: Object3D | null = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

/** Static instance data for the main view. The originals still own picking, editing and captures. */
export function createPropInstances(scene: Scene, props: ReadonlyMap<number, Object3D>, options: Options = {}) {
  const buckets: Bucket[] = [];
  const active: { bucket: Bucket; draw: InstancedMesh }[] = [];
  const eye = new Vector3();
  const origin = new Vector3();
  const matrix = new Matrix4();
  let rebuildNeeded = true;
  let visibilityDirty = true;

  function clear() {
    for (const { draws } of buckets) for (const draw of draws) {
      draw.removeFromParent();
      draw.dispose();
    }
    buckets.length = 0;
  }

  function rebuild() {
    clear();
    const groups = new Map<string, Member[]>();
    for (const [index, root] of props) {
      if (options.include && !options.include(root, index)) continue;
      root.updateWorldMatrix(true, true);
      const { x, z } = origin.setFromMatrixPosition(root.matrixWorld);
      const chunk = [Math.floor(x / 4), Math.floor(z / 4)];
      function collect(object: Object3D) {
        if (object instanceof Group) {
          if (object.renderOrder === 0) for (const child of object.children) collect(child);
          return;
        }
        // The entire LOD is replaced as a unit.
        const lod = object instanceof LOD ? object : undefined;
        const levels = lod ? lod.levels.map(level => level.object) : [object];
        if (!levels.length || (lod && (!lod.autoUpdate || lod.children.length !== levels.length ||
          lod.levels.some(level => level.hysteresis !== 0)))) return;
        if (!levels.every(canInstance) || levels.some(mesh => mesh.children.length || mesh.layers.mask !== object.layers.mask)) return;
        const key = JSON.stringify([chunk, lod?.levels.map(level => level.distance), ...levels.map(mesh => [
          mesh.geometry.id, Array.isArray(mesh.material), materialsOf(mesh).map(material => material.uuid),
          mesh.matrixWorld.determinant() < 0, mesh.layers.mask, mesh.renderOrder, mesh.frustumCulled, mesh.castShadow, mesh.receiveShadow,
        ])]);
        const member = { model: lod ?? levels[0], levels };
        const group = groups.get(key);
        if (group) group.push(member);
        else groups.set(key, [member]);
      }
      collect(root);
    }
    for (const members of groups.values()) {
      if (members.length < 2) continue;
      const { model, levels } = members[0];
      const draws = levels.map(mesh => {
        const draw = new InstancedMesh(mesh.geometry, mesh.material, members.length);
        // Keep instance matrices positive: three.js reverses winding at the draw level.
        if (mesh.matrixWorld.determinant() < 0) draw.scale.x = -1;
        draw.updateMatrix();
        draw.matrixAutoUpdate = false;
        draw.layers.mask = mesh.layers.mask;
        draw.renderOrder = mesh.renderOrder;
        draw.frustumCulled = mesh.frustumCulled;
        draw.castShadow = mesh.castShadow;
        draw.receiveShadow = mesh.receiveShadow;
        draw.visible = false;
        scene.add(draw);
        return draw;
      });
      const distances = model instanceof LOD ? model.levels.slice(1).map(level => level.distance) : [];
      buckets.push({ members, visible: [], draws, origins: new Box3(), distances });
    }
    rebuildNeeded = false;
    visibilityDirty = true;
  }

  function writeInstances(draw: InstancedMesh, members: Member[], level: number) {
    for (const [index, member] of members.entries()) {
      const world = member.levels[level].matrixWorld;
      draw.setMatrixAt(index, draw.scale.x < 0 ? matrix.multiplyMatrices(mirrorX, world) : world);
    }
    draw.instanceMatrix.needsUpdate = true;
  }

  function syncVisibility() {
    for (const bucket of buckets) {
      const visible = bucket.members.filter(({ model }) => visibleInTree(model));
      if (visible.length === bucket.visible.length && visible.every((member, index) => member === bucket.visible[index])) continue;
      bucket.visible = visible;
      if (visible.length < 2) continue;
      bucket.origins.makeEmpty();
      for (const { model } of visible) bucket.origins.expandByPoint(origin.setFromMatrixPosition(model.matrixWorld));
      bucket.draws.forEach((draw, level) => {
        draw.count = visible.length;
        writeInstances(draw, visible, level);
        draw.computeBoundingSphere();
      });
    }
    visibilityDirty = false;
  }

  function prepare(camera: PerspectiveCamera) {
    if (rebuildNeeded) rebuild();
    if (visibilityDirty) syncVisibility();
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (const bucket of buckets) {
      const { visible, draws, distances, origins } = bucket;
      if (visible.length < 2 || !draws[0].layers.test(camera.layers)) continue;
      let level = 0;
      if (distances.length) {
        const near = origins.distanceToPoint(eye) / camera.zoom;
        const { min, max } = origins;
        const far = Math.hypot(
          Math.max(Math.abs(min.x - eye.x), Math.abs(max.x - eye.x)),
          Math.max(Math.abs(min.y - eye.y), Math.abs(max.y - eye.y)),
          Math.max(Math.abs(min.z - eye.z), Math.abs(max.z - eye.z)),
        ) / camera.zoom;
        while (level < distances.length && near >= distances[level]) level++;
        // Keep the original per-object LOD at chunk boundaries.
        if (level < distances.length && far >= distances[level]) continue;
      }
      const draw = draws[level];
      if (options.uploadEveryFrame) writeInstances(draw, visible, level);
      draw.visible = true;
      for (const { model } of visible) model.visible = false;
      active.push({ bucket, draw });
    }
  }

  function restore() {
    for (const { bucket, draw } of active) {
      draw.visible = false;
      for (const { model } of bucket.visible) model.visible = true;
    }
    active.length = 0;
  }

  return {
    prepare, restore,
    invalidate() { rebuildNeeded = true; },
    invalidateVisibility() { visibilityDirty = true; },
    dispose() { restore(); clear(); rebuildNeeded = true; },
  };
}
