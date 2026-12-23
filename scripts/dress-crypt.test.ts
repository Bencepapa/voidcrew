import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOLE, dressCrypt, giantSpider, smallSpiders } from "../src/game/story/cryptSet";
import { CRYPT } from "./dress-crypt";

const dressed = dressCrypt(JSON.parse(readFileSync(CRYPT, "utf8")));
const wall = () => dressed.faceTextures.filter(entry => entry.x === HOLE.x && entry.y === HOLE.y && entry.face === HOLE.face);
assert.equal(wall().length, 1);
assert.equal(dressed.sounds.filter(sound => sound.sample === "wind-whistle").length, 1);
assert.deepEqual(dressCrypt(dressed), dressed, "a second run changes nothing");
wall()[0].texture = "a-crack-of-ones-own";
assert.deepEqual(dressCrypt(dressed, texture => texture.startsWith("a-crack")).faceTextures, dressed.faceTextures, "an opening chosen by hand stays");
const deleted = { actors: [{ x: 7, y: 1, actor: "fantasy_actor_998992a4-dbff-49e3-9f7f-e27f7ed8f5b0", facing: "S" }, { x: 1, y: 1, actor: "bandit", facing: "N" }] };
const small = smallSpiders(deleted);
assert.match(small.actors[0].actor, /3a1eff2e/);
assert.equal(small.actors[0].facing, "S");
assert.equal(small.actors[1].actor, "bandit", "a living type stays");
assert.match(giantSpider(small).actors[0].actor, /15e79d19/);
console.log("dress-crypt ok");
