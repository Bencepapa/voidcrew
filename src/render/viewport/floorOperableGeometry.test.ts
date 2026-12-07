import assert from "node:assert/strict";
import * as THREE from "three";
import { createFloorOpenings, cutFloorGeometry, cutOperableTile } from "./floorOperableGeometry";

const floor = new THREE.PlaneGeometry(1, 1, 3, 3);
const originalPositions = floor.getAttribute("position");
for (let i = 0; i < originalPositions.count; i++) {
  originalPositions.setZ(i, originalPositions.getX(i) / 10 + originalPositions.getY(i) / 20);
}
floor.setAttribute("uv1", floor.getAttribute("uv").clone());
floor.addGroup(0, floor.index!.count, 1);
const area = (geometry: THREE.BufferGeometry) => {
  const p = geometry.getAttribute("position");
  let total = 0;
  for (let i = 0; i < p.count; i += 3) {
    const ax = p.getX(i + 1) - p.getX(i), ay = p.getY(i + 1) - p.getY(i);
    const bx = p.getX(i + 2) - p.getX(i), by = p.getY(i + 2) - p.getY(i);
    total += (ax * by - ay * bx) / 2;
  }
  return total;
};
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
const opening = [0.62, 0.8] as const;
const surround = cutFloorGeometry(floor, opening, false);
const top = cutOperableTile(floor, opening, 1);
near(area(surround), 1 - 0.62 * 0.8);
near(area(top), 0.6 * 0.78);
near(area(surround) + area(cutOperableTile(floor, opening, 0)), 1);
assert.equal(top.groups[0].materialIndex, 1);
const p = top.getAttribute("position");
for (let i = 0; i < p.count; i++) {
  near(p.getZ(i), p.getX(i) / 10 + p.getY(i) / 20);
  for (const name of ["uv", "uv1"]) {
    near(top.getAttribute(name).getX(i), p.getX(i) + 0.5);
    near(top.getAttribute(name).getY(i), p.getY(i) + 0.5);
  }
}

const registry = createFloorOpenings([]);
const floorMesh = new THREE.Mesh(floor);
registry.register(0, 0, floorMesh);
registry.sync(new Map([["0,0", opening]]));
near(area(floorMesh.geometry), area(surround));
const lateMesh = new THREE.Mesh(floor);
registry.register(0, 0, lateMesh);
assert.equal(lateMesh.geometry, floorMesh.geometry);
registry.sync(new Map());
assert.equal(lateMesh.geometry, floor);
assert.equal(floorMesh.geometry, floor);
