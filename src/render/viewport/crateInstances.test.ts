import assert from "node:assert/strict";
import { BoxGeometry, Group, InstancedMesh, LOD, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three";
import { createCrateInstances } from "./crateInstances";

const scene = new Scene();
const props = new Map<number, Group>();
const geometry = new BoxGeometry();
const farGeometry = new BoxGeometry(0.9, 0.9, 0.9);
const material = new MeshBasicMaterial();
for (let index = 0; index < 2; index++) {
  const root = new Group();
  root.userData.propType = "crate1";
  root.position.set(index, 0, -5);
  const lod = new LOD();
  lod.addLevel(new Mesh(geometry, material), 0);
  lod.addLevel(new Mesh(farGeometry, material), 10);
  root.add(lod);
  props.set(index, root);
  scene.add(root);
}
const camera = new PerspectiveCamera(60, 1, 0.1, 100);
camera.updateMatrixWorld();
const instances = createCrateInstances(scene, props);
const currentBatch = () => scene.children.find(object => object instanceof InstancedMesh && object.visible) as InstancedMesh;
const lod = props.get(1)!.children[0] as LOD;
instances.prepare(camera);
assert.equal(currentBatch().count, 2);
assert.equal(currentBatch().geometry, geometry);
assert.equal(lod.levels[0].object.visible, false);
assert.equal(lod.autoUpdate, false);
instances.restore();
assert.equal(lod.levels[0].object.visible, true);
assert.equal(lod.autoUpdate, true);
assert.equal(currentBatch(), undefined);

props.get(1)!.position.x = 2;
camera.position.z = 15;
camera.updateMatrixWorld();
instances.prepare(camera);
const batch = currentBatch();
assert.equal(batch.geometry, farGeometry);
const matrix = new Matrix4();
batch.getMatrixAt(1, matrix);
assert.deepEqual(matrix.elements.slice(12, 15), [2, 0, -5]);
instances.dispose();
assert.equal(scene.children.length, 2);
assert.equal(lod.levels[1].object.visible, true);
