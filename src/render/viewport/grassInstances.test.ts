import assert from "node:assert/strict";
import { BoxGeometry, Group, InstancedMesh, LOD, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three";
import { createGrassInstances } from "./grassInstances";
import { updateStaticPropTransforms } from "./staticPropTransforms";

const scene = new Scene();
const geometry = new BoxGeometry();
const distant = new BoxGeometry(0.8);
const material = new MeshBasicMaterial({ alphaTest: 0.5 });
const props = new Map<number, Group>();
const blended = new MeshBasicMaterial({ transparent: true });
for (let index = 0; index < 2; index++) {
  const root = new Group();
  root.userData.propType = index ? "fence_mid" : "low_bush";
  root.position.set(index, 0, 1);
  const lod = new LOD();
  lod.addLevel(new Mesh(geometry, material), 0);
  lod.addLevel(new Mesh(distant, material), 10);
  root.add(lod, new Mesh(geometry, blended));
  scene.add(root);
  updateStaticPropTransforms(root);
  props.set(index, root);
}
const addUnmatched = (x: number, surface: MeshBasicMaterial, freeze = true) => {
  const root = new Group();
  root.position.set(x, 0, 1);
  const lod = new LOD();
  lod.addLevel(new Mesh(geometry, surface), 0);
  lod.addLevel(new Mesh(distant, surface), 10);
  root.add(lod);
  scene.add(root);
  if (freeze) updateStaticPropTransforms(root);
  props.set(props.size, root);
};
addUnmatched(4, material); // Different chunk.
addUnmatched(2, material.clone()); // Different material.
addUnmatched(3, material, false); // Moving root.
const camera = new PerspectiveCamera(60, 1, 0.1, 100);
camera.position.z = 5;
camera.updateMatrixWorld();
const grass = createGrassInstances(scene, props);
const visibleBatch = () => scene.children.find((obj): obj is InstancedMesh => obj instanceof InstancedMesh && obj.visible);
grass.prepare(camera);
const near = visibleBatch();
assert.equal(near?.geometry, geometry);
assert.equal(near?.count, 2);
assert.equal(props.get(0)?.children[0].visible, false);
assert.equal(props.get(0)?.children[1].visible, true);
assert.equal(scene.children.filter(obj => obj instanceof InstancedMesh).length, 2);
grass.restore();
assert.equal(props.get(0)?.children[0].visible, true);
grass.prepare(camera);
assert.equal(visibleBatch(), near);
grass.restore();
props.get(1)!.visible = false;
grass.invalidateVisibility();
grass.prepare(camera);
assert.equal(visibleBatch(), undefined);
grass.restore();
props.get(1)!.visible = true;
grass.invalidateVisibility();
camera.position.set(0, 0, 10.99);
camera.updateMatrixWorld();
grass.prepare(camera);
assert.equal(visibleBatch(), undefined); // Different LODs in the same chunk.
grass.restore();
camera.position.z = 20;
camera.updateMatrixWorld();
grass.prepare(camera);
assert.equal(visibleBatch()?.geometry, distant);
grass.restore();

const moved = props.get(1)!;
moved.position.x = 2;
moved.scale.x = -1;
const first = props.get(0)!;
first.scale.x = -1;
updateStaticPropTransforms(moved);
updateStaticPropTransforms(first);
grass.invalidate();
grass.prepare(camera);
const mirrored = visibleBatch()!;
const instance = new Matrix4();
mirrored.getMatrixAt(1, instance);
assert.ok(instance.determinant() > 0);
assert.deepEqual(mirrored.matrix.clone().multiply(instance).elements, (moved.children[0] as LOD).levels[1].object.matrixWorld.elements);
grass.dispose();
assert.equal(scene.children.length, 5);
