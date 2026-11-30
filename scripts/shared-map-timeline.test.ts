import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sharedMapTimelineOverlay, summarizeSharedMapTimeline } from "./shared-map-timeline.mjs";

const result = summarizeSharedMapTimeline({
  frames: [0, 17, 110, 128, 150, 200],
  tasks: [[10, 65], [120, 70], [200, 100]],
  requests: [[5, 15], [70, 105], [130, 152], [200, 250]],
}, 100, 200);

assert.equal(result.frames, 3);
assert.equal(result.p95, 93);
assert.equal(result.stalls, 1);
assert.equal(result.tasks, 1);
assert.equal(result.maxTask, 70);
assert.equal(result.requests, 2);
assert.deepEqual(result.worst, [{ start: 17, end: 110, duration: 93 }]);

const viewport = new URL("../src/components/GameViewport.tsx", import.meta.url);
const source = readFileSync(viewport, "utf8");
for (const input of [source, source.replace("onSharedPropsChanged(ids =>", "onSharedPropsChanged((ids) =>")]) {
  const output = sharedMapTimelineOverlay(input, viewport.pathname);
  assert.match(output.code, /source: "prop-event"/);
  assert.match(output.code, /source: "texture-event"/);
  assert.match(output.code, /start: buildStart, textureVersion/);
}
