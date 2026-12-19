import assert from "node:assert/strict";
import { planPrune } from "./pruneSharedPlan";

const files = [
  "fantasy/a/r1/diffuse.png", "fantasy/a/r1/meta.json",
  "fantasy/a/r2/diffuse.png", "fantasy/a/r2/meta.json",
  "fantasy/a/r3/diffuse.png", "fantasy/a/r3/meta.json",
  "fantasy/a/r4/diffuse.png", // being published
  "fantasy/prop/b/r1/meta.json", "fantasy/prop/b/r2/model.glb",
  "fantasy/c/r1/diffuse.png", "fantasy/c/r2/diffuse.png", // never completed
  "builtin/textures/d/r1/meta.json", "builtin/textures/d/r2/meta.json",
  "builtin/index/r1.json", "fantasy/legacy.png",
].map((path) => ({ path, size: 1 }));
const paths = (keep?: number, refs?: string[]) => planPrune(files, keep, refs).remove.map((file) => file.path);

assert.deepEqual(paths(), ["fantasy/a/r1/diffuse.png", "fantasy/a/r1/meta.json", "fantasy/a/r2/diffuse.png", "fantasy/a/r2/meta.json"]);
assert.deepEqual(paths(2), ["fantasy/a/r1/diffuse.png", "fantasy/a/r1/meta.json"]);
assert.deepEqual(paths(9), []);
assert.equal(planPrune(files).assets, 1);
const referenced = planPrune(files, 1, ["https://x/void-textures/fantasy/a/r1/diffuse.png"]);
assert.deepEqual(referenced.referenced, ["fantasy/a/r1/"]);
assert.deepEqual(referenced.remove.map((file) => file.path), ["fantasy/a/r2/diffuse.png", "fantasy/a/r2/meta.json"]);
assert.throws(() => planPrune(files, 0));
