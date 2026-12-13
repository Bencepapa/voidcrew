import assert from "node:assert/strict";
import { Mesh, MeshStandardMaterial, Texture } from "three";
import { buildOperableModel, setOperablePose } from "./operableModel";

const off = new Texture();
const on = new Texture();
const { group } = buildOperableModel("lever", [0.16, 0.3, 0.1], 0.35, 3, () => {}, undefined, { off, on });
const first = group.clone();
const second = group.clone();
const handle = first.getObjectByName("lever_handle")!;
const offParts = handle.getObjectByName("lever_off_skin")!;
const onParts = handle.getObjectByName("lever_on_skin")!;
assert.equal((offParts.children[0] as Mesh<never, MeshStandardMaterial>).material.map, off);
assert.equal((onParts.children[0] as Mesh<never, MeshStandardMaterial>).material.map, on);
assert.ok(offParts.visible && !onParts.visible);
const originalAngle = handle.rotation.x;
setOperablePose(first, true, false);
assert.ok(handle.rotation.x > originalAngle);
assert.ok(onParts.visible && !offParts.visible);
assert.equal(second.getObjectByName("lever_on_skin")!.visible, false);

const single = buildOperableModel("lever", [0.16, 0.3, 0.1], 0.35, 3, () => {}, undefined, { off }).group;
setOperablePose(single, true, false);
const parts = single.getObjectByName("lever_handle")!.children[0];
assert.equal((parts.children[0] as Mesh<never, MeshStandardMaterial>).material.map, off);
assert.equal(single.getObjectByName("lever_on_skin"), undefined);
