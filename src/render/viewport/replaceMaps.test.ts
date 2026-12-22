import assert from "node:assert/strict";
import * as THREE from "three";
import { replaceMaps } from "./replaceMaps";

const [old, next, other] = [new THREE.Texture(), new THREE.Texture(), new THREE.Texture()];
const wall = new THREE.MeshStandardMaterial({ map: old, normalMap: other });
const copy = wall.clone();
const plain = new THREE.MeshBasicMaterial({ map: other });
const line = new THREE.LineBasicMaterial();
const version = wall.version;
const changed = replaceMaps([wall, copy, plain, line], new Map([[old, next]]));
assert.deepEqual([...changed], [wall, copy]);
assert.equal(wall.map, next);
assert.equal(copy.map, next);
assert.equal(wall.normalMap, other);
assert.equal(plain.map, other);
// (the same slots are filled: no shader is compiled again)
assert.equal(wall.version, version);
