import assert from "node:assert/strict";
import { BoxGeometry, Group, InstancedMesh, LOD, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene } from "three";
import { createStaticPropInstances } from "./staticPropInstances";
import { createPropBillboardView, PropBillboard } from "./propBillboard";
import { freezeStaticProp, updateStaticPropTransforms } from "./staticPropTransforms";

const scene = new Scene();
const geometry = new BoxGeometry();
const distant = new BoxGeometry(0.8);
const material = new MeshBasicMaterial({ alphaTest: 0.5 });
const blended = new MeshBasicMaterial({ transparent: true });
const props = new Map<number, Group>();
function addProp(x: number, freeze = true) {
  const root = new Group();
  root.position.set(x, 0, -5);
  const lod = new LOD();
  lod.addLevel(new Mesh(geometry, material), 0);
  lod.addLevel(new Mesh(distant, material), 10);
  const shadow = new Mesh(geometry, blended);
  root.add(lod, shadow);
  scene.add(root);
  if (freeze) freezeStaticProp(root, "billboard");
  props.set(props.size, root);
  return { root, lod, shadow };
}
const first = addProp(0);
const second = addProp(1.5);
const otherChunk = addProp(4);
const offscreen = addProp(100);
const otherLayer = addProp(1);
otherLayer.lod.layers.set(1);
for (const { object } of otherLayer.lod.levels) object.layers.set(1);
const moving = addProp(2, false);

const camera = new PerspectiveCamera(90, 1, 0.1, 200);
camera.updateMatrixWorld();
const grass = createStaticPropInstances(scene, props);
const batchFor = (geo: BoxGeometry) => scene.children.find(
  (obj): obj is InstancedMesh => obj instanceof InstancedMesh && obj.visible && obj.geometry === geo,
);
const matrix = new Matrix4();
function positions(draw: InstancedMesh) {
  return Array.from({ length: draw.count }, (_, index) => {
    draw.getMatrixAt(index, matrix);
    return matrix.elements[12];
  });
}
grass.prepare(camera);
const near = batchFor(geometry)!;
assert.deepEqual(positions(near), [0, 1.5, 4]);
assert.equal(first.lod.visible, false);
assert.equal(first.shadow.visible, true);
assert.equal(offscreen.lod.visible, true);
assert.equal(otherLayer.lod.visible, true);
assert.equal(moving.lod.visible, true);
grass.restore();
assert.equal(first.lod.visible, true);

const quad = new PlaneGeometry(1, 2);
const farQuad = new PlaneGeometry(1, 2);
const billboardMaterial = new MeshStandardMaterial({ alphaTest: 0.5 });
const sprite = new PropBillboard(quad, billboardMaterial);
sprite.configure(createPropBillboardView(), 1);
const billboardRoots = new Map<number, Group>();
for (const x of [-1, 0, 1]) {
  const lod = new LOD();
  lod.addLevel(sprite.clone(), 0);
  lod.addLevel(sprite.cloneLevel(farQuad), 10);
  const root = new Group().add(lod);
  root.position.set(x, 1, -5);
  root.rotation.y = x;
  scene.add(root);
  freezeStaticProp(root, "billboard");
  billboardRoots.set(x, root);
}
const trees = createStaticPropInstances(scene, billboardRoots);
trees.prepare(camera, [billboardRoots.get(-1)!, billboardRoots.get(1)!]);
const treesBatch = scene.children.find((object): object is InstancedMesh => object instanceof InstancedMesh && object.geometry === quad)!;
assert.deepEqual(positions(treesBatch), [-1, 1]);
assert.equal(billboardRoots.get(0)!.children[0].visible, true);
assert.equal(billboardRoots.get(1)!.children[0].visible, false);
assert.equal(treesBatch.material, billboardMaterial);
assert.equal(treesBatch.customDepthMaterial, sprite.customDepthMaterial);
trees.restore();
camera.position.z = 10;
camera.updateMatrixWorld();
trees.prepare(camera);
const farTrees = scene.children.find((object): object is InstancedMesh => object instanceof InstancedMesh && object.geometry === farQuad)!;
assert.deepEqual(positions(farTrees), [-1, 0, 1]);
assert.equal(farTrees.material, billboardMaterial);
trees.dispose();
for (const root of billboardRoots.values()) root.removeFromParent();
camera.position.z = 0;
camera.updateMatrixWorld();
assert.equal(near.visible, false);

const version = near.instanceMatrix.version;
grass.prepare(camera);
assert.equal(batchFor(geometry), near);
assert.equal(near.instanceMatrix.version, version);
grass.restore();

second.root.visible = false;
otherChunk.lod.visible = false;
grass.prepare(camera);
assert.deepEqual(positions(near), [0]);
assert.ok(near.instanceMatrix.version > version);
grass.restore();
assert.equal(second.root.visible, false);
assert.equal(otherChunk.lod.visible, false);

second.root.visible = true;
otherChunk.lod.visible = true;
camera.position.z = 4.9;
camera.updateMatrixWorld();
grass.prepare(camera);
const far = batchFor(distant)!;
assert.deepEqual(positions(near), [0]);
assert.deepEqual(positions(far), [1.5, 4]);
assert.equal(second.lod.visible, false);
grass.restore();

camera.position.z = 20;
camera.updateMatrixWorld();
grass.prepare(camera);
assert.equal(near.count, 0);
assert.deepEqual(positions(batchFor(distant)!), [0, 1.5, 4]);
grass.restore();

first.root.scale.x = second.root.scale.x = -1;
updateStaticPropTransforms(first.root);
updateStaticPropTransforms(second.root);
otherChunk.root.visible = false;
grass.invalidate();
grass.prepare(camera);
const mirrored = batchFor(distant)!;
mirrored.getMatrixAt(1, matrix);
assert.ok(matrix.determinant() > 0);
assert.deepEqual(mirrored.matrix.clone().multiply(matrix).elements, second.lod.levels[1].object.matrixWorld.elements);
grass.dispose();
assert.equal(scene.children.length, props.size);
assert.equal(first.lod.visible, true);
