import assert from "node:assert/strict";
import { createSceneBackdropSampler } from "./sceneBackdrop";

const sample = createSceneBackdropSampler([
  { k: "image", src: "first", ms: 0 },
  { k: "black", on: true, ms: 100 },
  { k: "wait", ms: 50 },
  { k: "black", on: false, ms: 50 },
  { k: "image", src: "second", ms: 50 },
  { k: "wait", ms: 50 },
  { k: "image", ms: 100 },
]);
assert.deepEqual(sample(75), { under: "first", imageOpacity: 0.5, underOpacity: 1, blackOpacity: 0.25 });
assert.deepEqual(sample(150), { under: "second", imageOpacity: 0.5, underOpacity: 0.5, blackOpacity: 0 });
assert.equal(sample(200).underOpacity, 0);
