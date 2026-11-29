import { Frustum, InstancedMesh, LOD, Matrix4, Mesh, Sphere, type Object3D, type PerspectiveCamera, type Scene } from "three";

/** Experimental batching of the main view. The original crate meshes remain the picking and editing objects. */
export function createCrateInstances(scene: Scene, props: ReadonlyMap<number, Object3D>) {
  const batches = new Map<string, { draw: InstancedMesh; capacity: number }>();
  const frustum = new Frustum();
  const projection = new Matrix4();
  const bounds = new Sphere();
  const hidden: Mesh[] = [];
  const updatedLods: LOD[] = [];

  function prepare(camera: PerspectiveCamera) {
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const candidates = new Map<string, Mesh[]>();
    for (const prop of props.values()) {
      if (!prop.visible || prop.userData.propType !== "crate1") continue;
      prop.updateWorldMatrix(true, true);
      prop.traverseVisible(object => {
        if (object instanceof LOD && object.autoUpdate && object.layers.test(camera.layers)) {
          object.update(camera);
          object.autoUpdate = false;
          updatedLods.push(object);
        }
        if (!(object instanceof Mesh) || !object.layers.test(camera.layers)) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        if (materials.some(material => material.transparent || !material.depthWrite || !material.visible)) return;
        if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
        if (object.frustumCulled && !frustum.intersectsSphere(bounds.copy(object.geometry.boundingSphere!).applyMatrix4(object.matrixWorld))) return;
        const key = [object.geometry.id, ...materials.map(material => material.id)].join(":");
        const meshes = candidates.get(key);
        if (meshes) meshes.push(object);
        else candidates.set(key, [object]);
      });
    }
    for (const [key, batch] of batches) {
      if (candidates.has(key)) continue;
      batch.draw.removeFromParent();
      batch.draw.dispose();
      batches.delete(key);
    }
    for (const [key, sources] of candidates) {
      if (sources.length < 2) continue;
      let batch = batches.get(key);
      if (!batch || batch.capacity < sources.length) {
        batch?.draw.removeFromParent();
        batch?.draw.dispose();
        const { geometry, material } = sources[0];
        const capacity = 2 ** Math.ceil(Math.log2(sources.length));
        const draw = new InstancedMesh(geometry, material, capacity);
        draw.frustumCulled = false; // Each source has already passed the camera frustum.
        scene.add(draw);
        batch = { draw, capacity };
        batches.set(key, batch);
      }
      batch.draw.visible = true;
      batch.draw.count = sources.length;
      sources.forEach((source, index) => {
        batch.draw.setMatrixAt(index, source.matrixWorld);
        source.visible = false;
        hidden.push(source);
      });
      batch.draw.instanceMatrix.needsUpdate = true;
    }
  }

  function restore() {
    for (const source of hidden) source.visible = true;
    hidden.length = 0;
    for (const lod of updatedLods) lod.autoUpdate = true;
    updatedLods.length = 0;
    for (const { draw } of batches.values()) draw.visible = false;
  }

  return { prepare, restore, dispose() {
    restore();
    for (const { draw } of batches.values()) { draw.removeFromParent(); draw.dispose(); }
    batches.clear();
  } };
}
