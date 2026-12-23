import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CRYPT, HOLE, dressCrypt } from "./dress-crypt";

const dressed = dressCrypt(JSON.parse(readFileSync(CRYPT, "utf8")));
const wall = () => dressed.faceTextures.filter(entry => entry.x === HOLE.x && entry.y === HOLE.y && entry.face === HOLE.face);
assert.equal(wall().length, 1);
assert.equal(dressed.sounds.filter(sound => sound.sample === "wind-whistle").length, 1);
assert.deepEqual(dressCrypt(dressed), dressed, "a second run changes nothing");
wall()[0].texture = "a-crack-of-ones-own";
assert.deepEqual(dressCrypt(dressed).faceTextures, dressed.faceTextures, "a wall chosen by hand stays");
console.log("dress-crypt ok");
