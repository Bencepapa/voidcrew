import assert from "node:assert/strict";
import { plainSceneUrl, sceneUrlKeys, staleSceneUrls } from "./sceneCacheKeys";

const set = (base: string, pixelArt = true) => ({ diffuse: base + "diffuse.png", normal: "/textures/flat/normal.png", depth: base + "depth.png", pixelArt });
const before = sceneUrlKeys({ a: set("r1/"), b: set("r5/") });

assert.equal(before.size, 4, "the flat maps are left out");
assert.equal(staleSceneUrls(before, sceneUrlKeys({ a: set("r1/"), b: set("r5/"), c: set("r1c/") })).size, 0, "a new texture leaves the rest cached");
assert.deepEqual([...staleSceneUrls(before, sceneUrlKeys({ a: set("r2/"), b: set("r5/") }))], ["r1/diffuse.png", "r1/depth.png"], "only the revised one goes");
assert.deepEqual([...staleSceneUrls(before, sceneUrlKeys({ a: set("r1/", false), b: set("r5/") }))], ["r1/diffuse.png", "r1/depth.png"], "filtered another way");
assert.equal(plainSceneUrl("/voidcrew/textures/wall4/depth.png?v=3"), "/voidcrew/textures/wall4/depth.png");
assert.equal(plainSceneUrl("blob:http://x/1"), "blob:http://x/1");
