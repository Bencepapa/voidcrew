import assert from "node:assert/strict";
import * as THREE from "three";
import { BoxGeometry, Group, Line, LineBasicMaterial, BufferGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { passesEditTransparency, pastFaintProps, pastSeeThrough, raycastDrawn, seeThrough } from "./raycastObjects";

const scene = new Group();
const emitterMarker = new Group();
const ring = new Line(
  new BufferGeometry().setFromPoints([new Vector3(-1, 0, -1), new Vector3(1, 0, -1)]),
  new LineBasicMaterial(),
);
emitterMarker.visible = false;
emitterMarker.add(ring);
const item = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), new MeshBasicMaterial());
item.position.z = -2;
scene.add(emitterMarker, item);
scene.updateMatrixWorld(true);

const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1), 0, 3);
assert.equal(ray.intersectObjects(scene.children, true)[0]?.object, ring);
assert.equal(raycastDrawn(ray, scene.children)[0]?.object, item);

emitterMarker.visible = true;
assert.equal(raycastDrawn(ray, scene.children)[0]?.object, ring);
ring.visible = false;
assert.equal(raycastDrawn(ray, scene.children)[0]?.object, item);
item.visible = false;
assert.equal(raycastDrawn(ray, scene.children).length, 0);
let hiddenRaycasts = 0;
ring.raycast = () => { hiddenRaycasts++; };
ring.visible = true;
emitterMarker.visible = false;
assert.equal(raycastDrawn(ray, scene.children).length, 0);
assert.equal(hiddenRaycasts, 0);
emitterMarker.visible = true;
emitterMarker.raycast = () => false;
assert.equal(raycastDrawn(ray, scene.children).length, 0);
assert.equal(hiddenRaycasts, 0);
emitterMarker.layers.set(1);
raycastDrawn(ray, scene.children);
assert.equal(hiddenRaycasts, 1); // A non-matching parent layer does not block a matching child.

const transparent = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ transparent: true, depthWrite: false }));
assert.equal(passesEditTransparency(transparent, true, true), false);
transparent.userData.pickTransparentProp = true;
assert.equal(passesEditTransparency(transparent, false, true), true);
assert.equal(passesEditTransparency(transparent, false, false), false);
assert.equal(seeThrough(transparent), true);

const looseItem = new Group();
looseItem.userData.itemIndex = 0;
looseItem.add(transparent);
delete transparent.userData.pickTransparentProp;
assert.equal(passesEditTransparency(transparent, true, false), true);
assert.equal(passesEditTransparency(transparent, false, true), false);

// a translucent decal: only the decal and select tools point at it
const blendedDecal = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ transparent: true, depthWrite: false }));
blendedDecal.userData.decalIndex = 0;
assert.equal(passesEditTransparency(blendedDecal, true, true), false);
assert.equal(passesEditTransparency(blendedDecal, false, false, true), true);

// a cobweb in front of a door gives way to it; in front of a bare wall it is what is picked
const mesh = (opacity: number, faint: boolean) => {
  const made = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity }));
  if (faint) made.userData.pickTransparentProp = true;
  return { object: made };
};
const [web, curtain, door, wall] = [mesh(0.17, true), mesh(0.8, true), mesh(1, false), mesh(1, false)];
const isDoor = (object: THREE.Object3D) => object === door.object;
assert.deepEqual(pastFaintProps([web, web, door, wall], isDoor), [door, wall]);
assert.deepEqual(pastFaintProps([web, wall, door], isDoor), [web, wall, door]);
assert.deepEqual(pastFaintProps([curtain, door], isDoor), [curtain, door]);
assert.deepEqual(pastFaintProps([web], isDoor), [web]);
// in play the sword behind a cobweb is what is clicked, however thick the web; behind a wall it is not
const blended = (opacity: number) => ({ object: new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity })) });
const [thin, thick, sword] = [blended(0.05), blended(1), blended(1)];
const isSword = (object: THREE.Object3D) => object === sword.object;
const solidWall = mesh(1, false);
solidWall.object.material.transparent = false;
assert.deepEqual(pastSeeThrough([thin, thick, sword, solidWall], isSword), [sword, solidWall]);
assert.deepEqual(pastSeeThrough([thin, solidWall, sword], isSword), [thin, solidWall, sword]);
assert.deepEqual(pastSeeThrough([thin], isSword), [thin]);
