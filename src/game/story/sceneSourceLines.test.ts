import assert from "node:assert/strict";
import { sceneBeatAtTime, sceneBeatForLine, sceneBeatLines, sceneLineKind } from "./sceneSourceLines";
import type { SceneBeat } from "./storyScene";

assert.deepEqual(sceneLineKind("(after: 2s)[BALZAALI: Ezt nem hiszem el!]"), { kind: "line", key: "Ezt nem hiszem el!" });
assert.deepEqual(sceneLineKind("(after: 4s)[($sfx: \"shovel\")]"), { kind: "sfx", key: "shovel" });
assert.deepEqual(sceneLineKind("@party leave skeleton quiet"), undefined);
assert.deepEqual(sceneLineKind("@party join skeleton"), { kind: "notice", key: "skeleton" });
assert.deepEqual(sceneLineKind("@show digger"), { kind: "hide", key: "digger" });
assert.equal(sceneLineKind("(after: 13s)[(go-to: \"Sir\")]"), undefined);
assert.equal(sceneLineKind("(after: 5s)["), undefined);
assert.equal(sceneLineKind("]"), undefined);
assert.equal(sceneLineKind("@scene"), undefined);

const body = [
  "@scene",
  "($ambient: \"grasshopper\")",
  "(after: 2s)[BALZAALI: Hello]",
  "(after: 4s)[($sfx: \"shovel\")]",
  "(after: 5s)[",
  "@clear",
  "]",
  "(after: 6s)[BALZAALI: $nev is here]",
  "(after: 8s)[($sfx: \"shovel\")]",
];
const beats: SceneBeat[] = [
  { k: "ambient" },
  { k: "ambient", id: "grasshopper" },
  { k: "wait", ms: 2000 }, { k: "line", speaker: "balzaali", text: "Hello", auto: true },
  { k: "wait", ms: 2000 }, { k: "sfx", id: "shovel" },
  { k: "wait", ms: 1000 }, { k: "clear" },
  { k: "wait", ms: 1000 }, { k: "line", speaker: "balzaali", text: "Simon is here", auto: true },
  { k: "wait", ms: 2000 }, { k: "sfx", id: "shovel" },
];
const lines = sceneBeatLines(body, beats);
// the engine's own leading ambient reset takes the free line only if nothing else matches; keyed beats win first
assert.equal(lines[1], 1);
assert.equal(lines[3], 2);
assert.equal(lines[5], 3);
assert.equal(lines[7], 5);
assert.equal(lines[9], 7);
assert.equal(lines[11], 8);
assert.equal(lines[2], undefined);

assert.equal(sceneBeatForLine(lines, 2), 3);
assert.equal(sceneBeatForLine(lines, 4), 7, "a hook opener plays from the beat inside it");
assert.equal(sceneBeatForLine(lines, 99), undefined);

assert.equal(sceneBeatAtTime(beats, 0), 1);
assert.equal(sceneBeatAtTime(beats, 2500), 3);
assert.equal(sceneBeatAtTime(beats, 4000), 5);
assert.equal(sceneBeatAtTime([{ k: "wait", ms: 10 }], 0), undefined);
