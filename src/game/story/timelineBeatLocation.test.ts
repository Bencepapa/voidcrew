import assert from "node:assert/strict";
import { applyEdit } from "./storyTimelineSource";
import { readTweeSource } from "./storyTweeSource";
import { editableTimelineBeats, timelineBeatLocation } from "./timelineBeatLocation";

const source = ":: Scene\n@scene\n(after: 2s)[\n(after: 1s)[\n@image still\n]\n@clear\n]\n:: Other\n";
const [passage] = readTweeSource(source).passages;
const image = timelineBeatLocation(passage, 3)!;
assert.deepEqual(image, { blockIndex: 1, lineIndex: 1, atMs: 3000 });
assert.deepEqual(timelineBeatLocation(passage, 5), { blockIndex: 0, lineIndex: 4, atMs: 2000 });
assert.equal(timelineBeatLocation(passage, 0), undefined);
assert.ok(applyEdit(source, { passage: "Scene", ...image, kind: "move", atMs: 1500 }).includes("(after: 1.5s)[\n@image still\n]"));
const conditional = readTweeSource(":: Scene\n(if: $test)[\n(after: 1s)[\n@clear\n]\n]\n").passages[0];
assert.equal(timelineBeatLocation(conditional, 2), undefined);
const repeated = readTweeSource(":: Scene\n(after: 2s)[\n@image STILL\n]\n(after: 1s)[\n@image still\n]\n").passages[0];
assert.ok(editableTimelineBeats(repeated).every(location => location === undefined));
