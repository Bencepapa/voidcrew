import assert from "node:assert/strict";
import { Texture } from "three";
import { releaseSceneTextures } from "./sceneCache";

// on another map the pictures leave the graphics memory, but stay loaded for the next time
const wall = new Texture(), decal = new Texture();
const freed: Texture[] = [];
for (const texture of [wall, decal]) texture.addEventListener("dispose", () => freed.push(texture));
const cache = { textures: new Map([["wall", wall]]), decalTextures: new Map([["decal", Promise.resolve(decal)], ["gone", Promise.reject(new Error("404"))]]) };
releaseSceneTextures(cache);
await new Promise(done => setTimeout(done));
assert.deepEqual(freed, [wall, decal]);
assert.equal(cache.textures.get("wall"), wall);
assert.equal(cache.decalTextures.size, 2);
console.log("sceneCache ok");
