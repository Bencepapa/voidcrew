import assert from "node:assert/strict";
import { Group, LOD, Scene, Vector3, type Object3D } from "three";
import { freezeStaticProp } from "./staticPropTransforms";
import { createStaticMatrixSync, isStaticProp, refreshStaticPropPlacement, registerStaticMatrices, setStaticPropMoving, trackViewportMatrixChildren, updateViewportMatrixWorld } from "./staticSceneMatrices";

const browser = { __voidcrewStaticMatrices: true };
const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
Object.defineProperty(globalThis, "window", { value: browser, configurable: true });

try {
  const scene = new Scene();
  const deck = new Group();
  deck.position.x = 2;
  const wall = new LOD();
  const near = new Group();
  const far = new Group();
  wall.addLevel(near, 0).addLevel(far, 5);
  const tree = new Group();
  const branches = new Group();
  const door = new Group();
  const button = new Group();
  tree.position.x = 3;
  branches.position.y = 4;
  tree.add(branches);
  scene.add(deck);
  deck.add(wall, tree, door, button);
  registerStaticMatrices(wall);
  freezeStaticProp(tree, "billboard", deck);
  freezeStaticProp(button, "operable");
  trackViewportMatrixChildren(scene, deck);
  const sync = createStaticMatrixSync(scene, new Map([[0, tree], [1, button]]));
  const position = (object: Group) => new Vector3().setFromMatrixPosition(object.matrixWorld).toArray();
  const assertAutomatic = (automatic: boolean, ...objects: Object3D[]) => {
    for (const object of objects) {
      assert.equal(object.matrixAutoUpdate, automatic);
      assert.equal(object.matrixWorldAutoUpdate, automatic);
    }
  };
  assertAutomatic(false, wall, near, far, tree, branches);
  assertAutomatic(true, door, button);
  assert.deepEqual(position(branches), [5, 4, 0]);

  tree.removeFromParent();
  browser.__voidcrewStaticMatrices = false;
  sync();
  assertAutomatic(true, wall, near, far, tree, branches, door, button);
  assert.equal(isStaticProp(tree), true);
  const rebuilt = new Group();
  deck.add(rebuilt);
  registerStaticMatrices(rebuilt);
  assertAutomatic(true, rebuilt);
  tree.position.x = 6;
  refreshStaticPropPlacement(tree);
  assert.deepEqual(position(branches), [8, 4, 0]);
  deck.add(tree);
  refreshStaticPropPlacement(tree);
  assert.deepEqual(position(branches), [8, 4, 0]);

  setStaticPropMoving(tree, true);
  assert.equal(isStaticProp(tree), false);
  browser.__voidcrewStaticMatrices = true;
  sync();
  assertAutomatic(true, tree, branches, door, button);
  assertAutomatic(false, wall, near, far, rebuilt);
  tree.position.x = 7;
  let staticVisits = 0;
  const updateNear = near.updateMatrixWorld.bind(near);
  near.updateMatrixWorld = (force) => {
    staticVisits++;
    updateNear(force);
  };
  const slider = new Group();
  door.add(slider);
  door.position.x = 2;
  slider.position.x = 1;
  updateViewportMatrixWorld(scene);
  assert.equal(staticVisits, 0);
  assert.deepEqual(position(branches), [9, 4, 0]);
  assert.deepEqual(position(slider), [5, 0, 0]);
  setStaticPropMoving(tree, false);
  assertAutomatic(false, tree, branches);
  tree.position.x = 10;
  refreshStaticPropPlacement(tree);
  assert.deepEqual(position(branches), [12, 4, 0]);

  const impostor = new Group();
  impostor.position.x = 8;
  deck.add(impostor);
  registerStaticMatrices(impostor);
  slider.position.x = 3;
  door.removeFromParent();
  updateViewportMatrixWorld(scene);
  assert.deepEqual(position(impostor), [10, 0, 0]);
  assert.deepEqual(position(slider), [5, 0, 0]);
  deck.add(door);
  updateViewportMatrixWorld(scene);
  assert.deepEqual(position(slider), [7, 0, 0]);

  browser.__voidcrewStaticMatrices = false;
  sync();
  updateViewportMatrixWorld(scene);
  assert.equal(staticVisits, 1);
} finally {
  if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
  else Reflect.deleteProperty(globalThis, "window");
}

console.log("staticSceneMatrices ok");
