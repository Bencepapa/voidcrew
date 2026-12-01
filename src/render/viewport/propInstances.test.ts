import assert from "node:assert/strict";
import { BoxGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three";
import { createPropInstances } from "./propInstances";

const scene = new Scene();
const geometry = new BoxGeometry();
const base = new MeshBasicMaterial();
const roomMaterial = base.clone();
const otherRoomMaterial = base.clone();
const props = new Map<number, Group>();
function addProp(x: number) {
  const mesh = new Mesh(geometry, [base]);
  const root = new Group().add(mesh);
  root.position.set(x, 0, -5);
  props.set(props.size, root);
  scene.add(root);
  return mesh;
}
const first = addProp(-1);
const second = addProp(0);
const third = addProp(1);
const caster = addProp(2);
caster.castShadow = true;
const camera = new PerspectiveCamera(60, 1, 0.1, 100);
camera.updateMatrixWorld();
const instances = createPropInstances(scene, props);
const batchFor = (material: MeshBasicMaterial) => scene.children.find(
  (obj): obj is InstancedMesh => obj instanceof InstancedMesh && obj.visible &&
    Array.isArray(obj.material) && obj.material[0] === material,
);

instances.prepare(camera);
const baseBatch = batchFor(base)!;
assert.equal(baseBatch.count, 3);
assert.equal(caster.visible, true);
instances.restore();

first.material = [roomMaterial];
second.material = [roomMaterial];
third.material = [otherRoomMaterial];
instances.prepare(camera);
const roomBatch = batchFor(roomMaterial)!;
assert.equal(roomBatch.count, 2);
assert.equal(batchFor(otherRoomMaterial)?.count, 1);
assert.equal(baseBatch.count, 0);
assert.equal(first.visible, false);
assert.equal(second.visible, false);
assert.equal(third.visible, false);
instances.restore();
assert.equal(first.visible, true);

const version = roomBatch.instanceMatrix.version;
first.material = [roomMaterial];
second.material = [roomMaterial];
instances.prepare(camera);
assert.equal(batchFor(roomMaterial), roomBatch);
assert.equal(roomBatch.instanceMatrix.version, version);
instances.restore();

first.material = second.material = third.material = [base];
instances.prepare(camera);
assert.equal(batchFor(base), baseBatch);
assert.equal(baseBatch.count, 3);
assert.equal(roomBatch.count, 0);
instances.dispose();
assert.equal(scene.children.length, props.size);
