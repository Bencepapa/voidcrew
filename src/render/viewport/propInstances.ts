import { Frustum, Group, LOD, Matrix4, Mesh, NoBlending, NormalBlending, Sphere, Vector3, type Material, type Object3D, type PerspectiveCamera, type Scene } from "three";
import { PropInstanceBatch, type PropInstanceStats } from "./propInstanceBatch";

type GroupKey = { size: number; batches: Set<PropInstanceBatch> };
type Level = { mesh: Mesh; bounds: Sphere; group: GroupKey; mirrored: boolean; batch?: PropInstanceBatch };
type Member = { model: Mesh | LOD; levels: Level[]; distances: number[]; origin: Vector3 };
type Options = {
  include?: (root: Object3D, index: number) => boolean;
  uploadEveryFrame?: boolean;
};

function canInstanceMaterial(material: Material) {
  return !material.transparent && material.depthWrite && material.visible &&
    (material.blending === NoBlending || material.blending === NormalBlending) &&
    !("transmission" in material && Number(material.transmission) > 0);
}

function canInstance(mesh: Object3D): mesh is Mesh {
  // Off-camera casters and VSM receivers still have to reach the shadow pass.
  return mesh instanceof Mesh && Object.getPrototypeOf(mesh) === Mesh.prototype && !mesh.morphTargetInfluences &&
    mesh.frustumCulled && !mesh.castShadow && !mesh.receiveShadow && !mesh.children.length;
}

function visibleInTree(object: Object3D) {
  for (let node: Object3D | null = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

/** Static instance data for the main view. The originals still own picking, editing and captures. */
export function createPropInstances(scene: Scene, props: ReadonlyMap<number, Object3D>, options: Options = {}) {
  const members: Member[] = [];
  const groups = new Map<string, GroupKey>();
  const batches: { group: GroupKey; batch: PropInstanceBatch }[] = [];
  const hidden: Object3D[] = [];
  const eye = new Vector3();
  const frustum = new Frustum();
  const matrix = new Matrix4();
  const stats: PropInstanceStats = { draws: 0, instances: 0 };
  let rebuildNeeded = true;
  let frame = 0;

  function clear() {
    for (const { batch } of batches) batch.dispose();
    batches.length = 0;
    groups.clear();
    members.length = 0;
  }

  function rebuild() {
    clear();
    for (const [index, root] of props) {
      if (options.include && !options.include(root, index)) continue;
      root.updateWorldMatrix(true, true);
      collect(root);
    }
    let retained = 0;
    for (const member of members) {
      if (member.levels.some(({ group }) => group.size >= 2)) members[retained++] = member;
    }
    members.length = retained;
    groups.clear();
    rebuildNeeded = false;
  }

  function collect(object: Object3D) {
    if (object instanceof Group) {
      if (object.renderOrder === 0) for (const child of object.children) collect(child);
      return;
    }
    const lod = object instanceof LOD ? object : undefined;
    const meshes = lod ? lod.levels.map(level => level.object) : [object];
    if (!meshes.length || (lod && (!lod.autoUpdate || lod.children.length !== meshes.length ||
      lod.levels.some(level => level.hysteresis !== 0)))) return;
    if (!meshes.every(canInstance)) return;
    const levels = meshes.map((mesh, index): Level => {
      const mirrored = mesh.matrixWorld.determinant() < 0;
      const key = JSON.stringify([index, mesh.geometry.id, mirrored, mesh.layers.mask, mesh.renderOrder]);
      let group = groups.get(key);
      if (!group) {
        group = { size: 0, batches: new Set() };
        groups.set(key, group);
      }
      group.size++;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const bounds = new Sphere().copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
      return { mesh, bounds, group, mirrored };
    });
    members.push({
      model: lod ?? meshes[0], levels, distances: lod?.levels.slice(1).map(level => level.distance) ?? [],
      origin: new Vector3().setFromMatrixPosition(object.matrixWorld),
    });
  }

  function prepare(camera: PerspectiveCamera) {
    if (rebuildNeeded) rebuild();
    frame++;
    stats.draws = stats.instances = 0;
    eye.setFromMatrixPosition(camera.matrixWorld);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem, camera.reversedDepth);
    for (const { model, levels, distances, origin } of members) {
      if (!model.layers.test(camera.layers) || !visibleInTree(model)) continue;
      let index = 0;
      if (distances.length) {
        const distance = eye.distanceTo(origin) / camera.zoom;
        while (index < distances.length && distance >= distances[index]) index++;
      }
      const level = levels[index];
      const { mesh, bounds, group, mirrored } = level;
      if (group.size < 2 || !mesh.layers.test(camera.layers) || !frustum.intersectsSphere(bounds)) continue;
      // Auto-updating LODs set their child visibility during projection. A
      // single-level LOD leaves its child's own visibility alone.
      if (levels.length === 1 && !mesh.visible) continue;
      const material = mesh.material;
      if (Array.isArray(material) ? !material.every(canInstanceMaterial) : !canInstanceMaterial(material)) continue;
      let batch = level.batch;
      if (!batch?.matches(material)) {
        batch = undefined;
        for (const candidate of group.batches) {
          if (candidate.matches(material)) {
            batch = candidate;
            break;
          }
        }
        if (!batch) {
          batch = new PropInstanceBatch(scene, mesh, mirrored, group.size, material);
          group.batches.add(batch);
          batches.push({ group, batch });
        }
        level.batch = batch;
      }
      batch.add(mesh, frame);
      hidden.push(model);
      model.visible = false;
    }
    let retained = 0;
    for (const entry of batches) {
      const { group, batch } = entry;
      // Room variants can be replaced when a capture is evicted. Retain the
      // buffers for brief visibility changes without keeping old variants forever.
      if (frame - batch.lastUsed > 120) {
        batch.dispose();
        group.batches.delete(batch);
      } else {
        batch.submit(matrix, stats, options.uploadEveryFrame ?? false);
        batches[retained++] = entry;
      }
    }
    batches.length = retained;
    return stats;
  }

  function restore() {
    for (const model of hidden) model.visible = true;
    hidden.length = 0;
    for (const { batch } of batches) batch.restore();
  }

  return {
    prepare, restore,
    invalidate() { rebuildNeeded = true; },
    dispose() { restore(); clear(); rebuildNeeded = true; },
  };
}
