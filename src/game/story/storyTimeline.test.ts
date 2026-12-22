import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { StoryEngine } from "./storyEngine";
import { buildBundle } from "./storyParse";
import { applyEdit, buildTimeline } from "./storyTimeline";

const fixture = readFileSync("src/game/story/fixtures/opening-3.twee", "utf8");
function open(twee: string) {
  const { bundle, problems } = buildBundle([{ id: "intro", twee }]);
  assert.deepEqual(problems.filter(problem => problem.severity === "error"), []);
  const engine = new StoryEngine(bundle, { has: () => 0, party: () => false });
  const scene = engine.dispatch("map_entered", "opening-grave-2#3").find(effect => effect.kind === "window")?.scene;
  assert.ok(scene);
  return { engine, timeline: buildTimeline({ scene }) };
}

const { engine, timeline } = open(fixture);
assert.deepEqual(timeline.tracks.image.map(({ atMs, durMs, beat }) => [atMs, durMs, beat.k === "image" && beat.src]),
  [[0, 0, "nyito3-1"], [13000, 1000, "nyito3-2"], [18000, 1500, "nyito3-3"]]);
assert.equal(timeline.durationMs, 31000);
assert.equal(timeline.tracks.text[0].atMs, 2000);
assert.deepEqual(Object.keys(timeline.tracks), ["text", "image", "sound", "camera", "props", "system"]);

const image = { passage: "Sir", blockIndex: 3, lineIndex: 1 };
assert.equal(applyEdit(fixture, { ...image, kind: "move", atMs: timeline.tracks.image[2].atMs - 13000 }), fixture);
assert.equal(applyEdit(fixture, { ...image, kind: "duration", durationMs: timeline.tracks.image[2].durMs! }), fixture);
assert.equal(applyEdit(fixture, { passage: "Sotet", blockIndex: 0, lineIndex: 0, kind: "move", atMs: timeline.tracks.text[0].atMs }), fixture);

const end = buildTimeline(engine.choose(0).view!);
assert.ok(end.tracks.camera.some(item => item.beat.k === "glow"));
assert.ok(end.tracks.system.some(item => item.beat.k === "notice"));
assert.equal(end.durationMs, 16500);
assert.equal(applyEdit(fixture, { passage: "Vege", kind: "duration", blockIndex: 2, lineIndex: 2, durationMs: 2000 }), fixture);

const moved = applyEdit(fixture, { ...image, kind: "move", atMs: 4000 });
assert.equal(moved, fixture.replace('(after: 4s)[($sfx: "shovel")]\n(after: 5s)[($sfx: "shovel")\n@image nyito3-3 1.5\n]',
  '(after: 4s)[\n($sfx: "shovel")\n@image nyito3-3 1.5\n]\n(after: 5s)[($sfx: "shovel")\n]'));
assert.equal(open(moved).timeline.tracks.image[2].atMs, 17000);
const resized = applyEdit(fixture, { ...image, kind: "duration", durationMs: 2250 });
assert.equal(resized, fixture.replace("@image nyito3-3 1.5", "@image nyito3-3 2.25"));
assert.equal(open(resized).timeline.tracks.image[2].durMs, 2250);
assert.equal(applyEdit(fixture, { passage: "Vege", kind: "duration", blockIndex: 3, lineIndex: 2, durationMs: 250 }),
  fixture.replace("source=lantern time=1", "source=lantern time=0.25"));

const inserted = applyEdit(fixture, { passage: "Sir", kind: "insert", atMs: 4250, line: "@clear" });
assert.ok(inserted.includes("(after: 4.25s)[\n@clear\n]"));
assert.ok(open(inserted).timeline.tracks.system.some(item => item.beat.k === "clear" && item.atMs === 17250));
const deleted = applyEdit(fixture, { passage: "Sir", kind: "delete", blockIndex: 4, lineIndex: 1 });
assert.equal(deleted, fixture.replace("(after: 5.5s)[\n@clear\n]", ""));
assert.ok(!open(deleted).timeline.tracks.system.some(item => item.atMs === 18500));

const crlf = "\uFEFF" + fixture.replace(/\n/g, "\r\n");
assert.equal(applyEdit(crlf, { ...image, kind: "duration", durationMs: 2250 }), crlf.replace("@image nyito3-3 1.5", "@image nyito3-3 2.25"));
const nested = ":: Scene\n@scene\n(after: 2s)[\n(after: 500ms)[\n@image still\n]\n]\n:: Other\n";
assert.equal(applyEdit(nested, { passage: "Scene", blockIndex: 1, lineIndex: 1, kind: "move", atMs: 2500 }), nested);
assert.equal(applyEdit(nested, { passage: "Scene", kind: "insert", atMs: 2500, line: "@clear" }), nested.replace("@image still\n", "@image still\n@clear\n"));
assert.equal(applyEdit(nested, { passage: "Scene", blockIndex: 1, lineIndex: 1, kind: "move", atMs: 1000 }),
  nested.replace("(after: 500ms)[\n@image still\n]\n]", "\n]\n(after: 1s)[\n@image still\n]"));
assert.equal(applyEdit(":: A\n(after: 0s)[]\n", { passage: "A", kind: "insert", atMs: 0, line: "@clear" }),
  ":: A\n(after: 0s)[\n@clear\n]\n");
assert.equal(buildTimeline({ scene: [{ k: "wait", ms: 500 }] }).durationMs, 500);
