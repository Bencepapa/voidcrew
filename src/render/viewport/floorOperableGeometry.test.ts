import assert from "node:assert/strict";
import * as THREE from "three";
import { createFloorOpenings, cutFloorGeometry, cutOperableTile } from "./floorOperableGeometry";
import { plateSides } from "./plateSides";
import { createPlateSupport } from "./plateSupport";
import { resolveFloorOperableAppearance } from "../../game/floorOperableAppearance";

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
let capVisible = true;
registry.sync(new Map([["0,0", { opening, isVisible: () => capVisible }]]));
near(area(floorMesh.geometry), area(surround));
const cut = floorMesh.geometry;
capVisible = false;
registry.refreshVisibility();
assert.equal(floorMesh.geometry, floor);
const previewFloor = new THREE.Mesh(floor);
registry.register(0, 0, previewFloor);
assert.equal(previewFloor.geometry, floor);
capVisible = true;
registry.refreshVisibility();
assert.equal(floorMesh.geometry, cut);
assert.equal(previewFloor.geometry, cut);
registry.sync(new Map());
assert.equal(previewFloor.geometry, floor);
assert.equal(floorMesh.geometry, floor);

const round = [0.62, 0.62, "round"] as const;
const roundTop = cutFloorGeometry(floor, round, true);
const roundSurround = cutFloorGeometry(floor, round, false);
near(area(roundTop), 16 * 0.31 ** 2 * Math.sin(Math.PI / 16));
near(area(roundTop) + area(roundSurround), 1);
const sleeve = plateSides(roundTop, round, -0.15, true);
const edge = sleeve.getAttribute("position");
assert.ok(edge.count > 32 * 6);
for (let i = 0; i < edge.count; i++) {
  if (Math.abs(edge.getY(i) + 0.15) < 1e-6) continue;
  near(edge.getY(i), edge.getX(i) / 10 - edge.getZ(i) / 20);
}

// Sample the cap and its riders in the middle of a press without relying on
// the browser's frame rate or real-time scheduling.
let now = 0;
const frames: FrameRequestCallback[] = [];
Object.defineProperty(performance, "now", { value: () => now, configurable: true });
globalThis.requestAnimationFrame = (frame) => frames.push(frame);
const { buildOperableModel, setOperablePose } = await import("../operableModel");
const support = createPlateSupport();
const appearance = resolveFloorOperableAppearance("plate", { plateStyle: "raised", plateHeight: 20, sinkMs: 200 });
const material = new THREE.MeshStandardMaterial();
const sideMaterial = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
const [group] = [round, opening].map(shape => {
  const geometry = cutOperableTile(floor, shape, appearance.gap);
  const { group } = buildOperableModel("plate", [0.62, 0.05, 0.62], 0, 3, () => {}, {
    appearance, opening: shape, geometry, source: floor, material, sideMaterial,
  });
  const side = group.getObjectByName("plate_top")!.children[1] as THREE.Mesh;
  assert.equal(side.material, sideMaterial);
  const positions = side.geometry.getAttribute("position");
  const uv = side.geometry.getAttribute("uv");
  assert.ok(uv.count > 0);
  // The first two vertices of each outward quad form a vertical edge.
  for (let i = 0; i < uv.count; i += 6) {
    near(uv.getX(i), uv.getX(i + 1));
    const scale = (uv.getY(i) - uv.getY(i + 1)) / (positions.getY(i) - positions.getY(i + 1));
    near(Math.abs(uv.getX(i + 2) - uv.getX(i)), scale * Math.hypot(
      positions.getX(i + 2) - positions.getX(i), positions.getZ(i + 2) - positions.getZ(i),
    ));
  }
  if (shape[2] === "round") {
    near(Math.min(...uv.array.filter((_, i) => i % 2 === 0)), 0);
    near(Math.max(...uv.array.filter((_, i) => i % 2 === 0)), 1);
  }
  return group;
});
support.add("0,0", group);
near(support.offsetAt(0, 0, 0), 0.2);
assert.equal(support.offsetAt(0.3, 0.3, 0), 0, "a point outside the round cap stays on the floor");
setOperablePose(group, true, true);
now = 100;
frames.shift()!(now);
near(group.getObjectByName("plate_top")!.position.y, 0.05);
near(support.offsetAt(0, 0, 0), 0.05);
now = 200;
frames.shift()!(now);
near(support.offsetAt(0, 0, 0), 0);
setOperablePose(group, false, true);
now = 300;
frames.shift()!(now);
near(support.offsetAt(0, 0, 0), 0.15);
now = 400;
frames.shift()!(now);
near(support.offsetAt(0, 0, 0), 0.2);
