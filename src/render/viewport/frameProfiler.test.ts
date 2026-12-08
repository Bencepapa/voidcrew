import assert from "node:assert/strict";
import { Object3D, Scene } from "three";
import { createFrameProfiler } from "./frameProfilerHistory";
import { renderMainScene } from "./mainSceneRender";

let time = 0;
const prof = createFrameProfiler(() => time);
const section = (name: string) => prof.summary().sections.find(row => row.name === name);

assert.deepEqual(prof.summary().total, { med: 0, p95: 0 });
assert.deepEqual(prof.spikes(), []);
prof.begin("camera");
prof.end("camera");

// Wrap the summary ring while preserving early spikes and verify nearest-rank p95.
for (let work = 1; work <= 605; work++) {
  prof.frameStart();
  prof.begin("camera");
  time += work;
  prof.end("camera");
  if (work <= 5) {
    prof.begin("materials");
    time += 1_000;
    prof.end("materials");
  }
  prof.frameEnd();
}
assert.equal(prof.summary().frames, 600);
assert.deepEqual(prof.summary().total, { med: 305.5, p95: 575 });
assert.deepEqual(prof.summary().sections[0], { name: "camera", med: 305.5, p95: 575, "share%": 100 });
assert.deepEqual(section("materials"), { name: "materials", med: 0, p95: 0, "share%": 0 });
assert.deepEqual(prof.spikes().map(row => row.frame), [5, 4, 3, 2, 1, ...Array.from({ length: 25 }, (_, i) => 605 - i)]);
assert.deepEqual(prof.spikes(603).map(row => row.total), [1005, 1004, 1003, 1002, 1001, 605, 604]);
assert.equal(prof.spikes()[0].sections.materials, 1000);

prof.reset();
assert.equal(prof.summary().frames, 0);
assert.deepEqual(prof.spikes(0), []);
prof.frameStart();
prof.begin("lightPool");
time += 2;
prof.begin("sightVisibility");
time += 5;
prof.end("sightVisibility");
time += 3;
prof.end("lightPool");
prof.begin("sightVisibility");
time += 1;
prof.end("sightVisibility");
time += 1;
prof.frameEnd();
assert.deepEqual(prof.summary().total, { med: 12, p95: 12 });
assert.deepEqual(prof.summary().other, { med: 1, p95: 1 });
assert.deepEqual(section("sightVisibility"), { name: "sightVisibility", med: 6, p95: 6, "share%": 50 });
assert.equal(section("lightPool")?.med, 5);
assert.deepEqual(prof.spikes(), []);
assert.equal(prof.spikes(11)[0].sections.sightVisibility, 6);
assert.equal(prof.spikes(11)[0].other, 1);

const info = { autoReset: true, render: { calls: 0, triangles: 0 }, programs: [{}], memory: { textures: 2, geometries: 3 } };
prof.reset();
for (const calls of [12, 14]) {
  prof.frameStart(info);
  prof.begin("matrixWorld");
  time += 4;
  prof.end("matrixWorld");
  prof.begin("mainRender");
  info.render.calls = calls;
  info.render.triangles = calls * 3;
  time += 13;
  prof.end("mainRender");
  // Composer effects can replace the draw counters after the scene draw.
  info.render.calls = 1;
  info.render.triangles = 1;
  if (calls === 14) {
    info.programs.push({});
    info.memory.textures++;
    info.memory.geometries--;
  }
  prof.frameEnd();
}
const [latest, first] = prof.spikes();
assert.deepEqual(latest.renderInfo, {
  calls: 14, triangles: 42, programs: 2, textures: 3, geometries: 2,
  delta: { calls: 2, triangles: 6, programs: 1, textures: 1, geometries: -1 },
});
assert.deepEqual(first.renderInfo?.delta, { calls: null, triangles: null, programs: 0, textures: 0, geometries: 0 });
assert.equal(section("matrixWorld")?.med, 4);
assert.equal(section("mainRender")?.med, 13);

prof.reset();
prof.frameStart(info);
info.programs.push({});
time += 20;
prof.frameEnd();
assert.equal(prof.spikes()[0].other, 20);
assert.equal(prof.spikes()[0].renderInfo?.delta.programs, 1);

const task = prof.task("slice", function (this: { base: number }, elapsed: number) {
  time += elapsed;
  return this.base + elapsed;
});
assert.equal(task.call({ base: 2 }, 9), 11);
const failure = prof.task("failure", () => { time += 10; throw new Error("failed"); });
assert.throws(failure, /failed/);
assert.deepEqual(prof.tasks(9), [{ name: "failure", duration: 10 }, { name: "slice", duration: 9 }]);
const work = prof.work("minimapRender", () => { time += 15; });
prof.frameStart();
work();
prof.frameEnd();
assert.equal(prof.spikes()[1].sections.minimapRender, 15);
assert.equal(prof.tasks().length, 2);
work();
assert.deepEqual(prof.tasks(11), [{ name: "minimapRender", duration: 15 }]);
for (let index = 0; index < 201; index++) task.call({ base: 0 }, index);
assert.equal(prof.tasks().length, 200);
assert.deepEqual(prof.tasks(199), [{ name: "slice", duration: 200 }, { name: "slice", duration: 199 }]);
assert.equal(prof.tasks().at(-1)?.duration, 1);
prof.reset();
assert.deepEqual(prof.tasks(), []);

const scene = new Scene();
const animated = new Object3D();
scene.add(animated);
animated.position.x = 3;
assert.throws(() => renderMainScene(scene, () => {
  assert.equal(scene.matrixWorldAutoUpdate, false);
  assert.equal(animated.matrixWorld.elements[12], 3);
  throw new Error("draw failed");
}), /draw failed/);
assert.equal(scene.matrixWorldAutoUpdate, true);

console.log("frameProfiler ok");
