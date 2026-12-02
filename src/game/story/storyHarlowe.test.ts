import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { storyRevisionWarnings } from "./storyAuthorChecks";
import { buildStoryFromSources } from "./storyBundle";
import { allNodes } from "./storyParse";
import { StoryEngine } from "./storyEngine";
import { convertHarlowe } from "./storyHarlowe";
import { createStoryPreview, previewInitialState } from "./storyPreview";
import { isStoryTwee } from "./storySources";
import { readTweeSource } from "./storyTweeSource";

const id = "harlowe";
const metadata = ':: StoryData\n{"format":"Harlowe","format-version":"3.3.8","start":"Start"}\n';
const build = (twee: string) => buildStoryFromSources([{ id, twee }]);
const errors = (twee: string) => build(twee).problems.filter(p => p.severity === "error");
const host = { has: () => 0, party: () => false };
const testEngine = ({ bundle }: ReturnType<typeof build>) => new StoryEngine(bundle, host, previewInitialState(bundle, id));
const example = readFileSync(new URL("../../story/example/harlowe.twee", import.meta.url), "utf8");

assert.ok(isStoryTwee(example));
assert.ok(!isStoryTwee(metadata + ":: Start\nText.\n[[Next]]\n:: Next\n@end"));
assert.ok(!isStoryTwee(':: StoryData\n{"format":"SugarCube"}\n:: Start\n(set: $x to 3)'));
assert.ok(isStoryTwee(":: Start\n(\nset: $x to 1)"));
assert.ok(isStoryTwee(metadata + ":: Enter\n@on map_entered town"));
assert.ok(!isStoryTwee(":: Start\n@example (if: $x)"));
assert.deepEqual(errors(example), []);

const twee = metadata + [
  ":: Hidden [debug-startup]", "(set: $x to 99, $debug_only to 88, $y to \"debug\")", "(unsupported:)",
  ":: Start", "@npc smith", "@bind $has_potion = has(potion)",
  '(set: $x to 2)(set: $y to $x + 3, $greeting to "Hello, (west)",',
  ' $flag to true, $x to it + 1)',
  "(set: $x to it - 1)",
  "(if: $x is 2 and ($y >= 5 or not $flag))[",
  "  @give key 1",
  '(if: $has_potion is true)[Have $greeting, (print: $y).](else:)[No potion.]',
  "](else-if: $x is not 2)[First else-if.]",
  "(else-if: $x < 4 and $y <= 5)[Second else-if.]",
  "(else:)[Final else.]",
  "@if x == 2", "@set y += 1", "@endif",
  '$x is below $y; (print: $flag).',
  '(link-goto: "Go, now ->", "Arrow -> Room")',
  '(link-goto: "Single") [[Right->Next]] [[Next<-Left]] [[Next]]',
  ":: Arrow -> Room", '(print: $y)',
  ":: Single", "Previous text. (go-to: 'Next')", "(set: $x to 900)",
  ":: Next", "Next with $x.",
  ":: Event", "@on map_entered test", "@window", "An event.",
].join("\r\n");

const source = readTweeSource(twee);
const converted = convertHarlowe(id, source.passages, source.preamble);
assert.deepEqual(converted.problems, []);
assert.deepEqual(converted.vars, { x: 2, y: 0, greeting: "Hello, (west)", flag: true });
assert.deepEqual([...converted.bindings], [["has_potion", "potion"]]);
const start = converted.passages.find(p => p.name === "Start")!;
const branch = start.body.find(line => "branch" in line);
assert.ok(branch && "branch" in branch);
assert.ok(branch.branch.then.some(line => "raw" in line && line.raw === "  @give key 1"));
assert.deepEqual(errors(twee), []);
const { bundle } = build(twee);
const file = bundle.files[id];
assert.equal(file.harlowe, true);
assert.equal(file.kind, "global");
assert.deepEqual(file.handlers, ["Event"]);
assert.ok(!file.order.includes("Hidden"));
const initial = previewInitialState(bundle, id);
const preview = createStoryPreview(bundle, initial, "potion=2", "");
const result = preview.start(id, "Start");
assert.match(result.view!.text, /Have Hello, \(west\), 5\./);
assert.match(result.view!.text, /2 is below 6; true\./);
assert.ok(result.effects.some(effect => effect.kind === "give" && effect.item === "key"));
assert.deepEqual(allNodes(file.passages.Start.nodes).flatMap(n => n.k === "choice" ? [[n.label, n.to]] : []), [
  ["Go, now ->", "Arrow -> Room"], ["Single", "Single"], ["Right", "Next"], ["Left", "Next"], ["Next", "Next"],
]);
assert.equal(preview.choose(0).view?.text, "6");
assert.equal(preview.start(id, "Single").view?.text, "Next with 2.");
assert.equal(preview.fire("map_entered", "test").view?.text, "An event.");
assert.match(createStoryPreview(bundle, initial, "", "").start(id, "Start").view!.text, /No potion\./);
const simultaneous = build(":: Start\n(set: $x to 5)(set: $x to 2, $y to $x - 1)Now $x and $y.");
assert.equal(testEngine(simultaneous).testPassage(id, "Start").view?.text, "Now 2 and 4.");

const editable = build(metadata + ':: FileData\n@var visits = 0\n:: Start\n(if: $visits > 0)[Visited $visits times.](else:)[First visit.]');
const engine = testEngine(editable);
assert.equal(engine.testPassage(id, "Start").view?.text, "First visit.");
assert.ok(engine.debugSetVar(id, "visits", 4));
assert.equal(engine.testPassage(id, "Start").view?.text, "Visited 4 times.");
const chain = build(":: Start\n(if: $n is 1)[One](else-if: $n is 2)[Two](else-if: $n is 3)[Three](else:)[Other]");
const branching = testEngine(chain);
for (const [value, expected] of [[1, "One"], [2, "Two"], [3, "Three"], [4, "Other"]] as const) {
  assert.ok(branching.debugSetVar(id, "n", value));
  assert.equal(branching.testPassage(id, "Start").view?.text, expected);
}

const invalid = "\uFEFF" + [
  ":: Setup [startup]", "(set: $x to 5)", ":: Banner [header footer]", ":: Start", "@npc smith",
  "(if: true)[", "(print:", '  (color: "red"))', "(random: 1, 2)", "(either: 1, 2)", '(display: "Setup")',
  '[[Missing]]', "]", "(else-if: true)[OK]", "(else:)[fine]", "(else:)[stray]",
].join("\r");
const problems = errors(invalid);
for (const [line, construct] of [[1, "startup"], [3, "header"], [3, "footer"], [8, "color"],
  [9, "random"], [10, "either"], [11, "display"], [12, "Missing"], [16, "else"]] as const) {
  assert.ok(problems.some(p => p.file === id && p.line === line && p.passage && p.message.includes(construct)), `Missing ${construct} at ${line}`);
}
assert.ok(errors(":: Start\n(set: $x to (a: 1, 2))").some(p => p.line === 2 && p.message.includes('"a"')));
const nestedErrors = errors(metadata + ":: Start\n(unknown:\n  (another: 1))");
assert.ok(nestedErrors.some(p => p.line === 4 && p.message.includes('"unknown"')));
assert.ok(nestedErrors.some(p => p.line === 5 && p.message.includes('"another"')));
assert.ok(errors(":: Start\n(if: true)[Unclosed").some(p => p.line === 2 && p.message.includes('"if"')));
assert.ok(errors(":: Start\n(if: true)[\n@if missing\n]\n@endif").some(p => p.line === 3 && p.message.includes("@endif")));
assert.ok(errors(":: Start\n@bind $x = has(potion)\n(set: $x to false)").some(p => p.line === 3 && p.message.includes("read-only")));
assert.ok(errors(":: FileData\n@bind $x = has(potion)\n@kind invalid").some(p => p.line === 3 && p.message.includes("invalid")));
assert.ok(errors(metadata + ":: Start\n@npc smith\n@when unknown").some(p => p.line === 5 && p.message.includes("unknown")));
assert.equal(build(":: FileData\n:: Start\n$x and (set: $x to 1)").bundle.files[id].kind, "global");
assert.ok(errors(":: FileData\n:: Start\nPlain story").some(p => p.message.includes("no @kind")));

const legacy = build(":: FileData\n@kind global\n:: Start\n@npc smith\nA literal $x. [[Next|Next]]\n:: Next\n@end");
assert.equal(legacy.bundle.files[id].harlowe, undefined);
assert.equal(testEngine(legacy).talk("smith").view?.text, "A literal $x.");
assert.deepEqual(storyRevisionWarnings({ id, twee }, twee), []);
assert.deepEqual(storyRevisionWarnings({ id, twee }, ":: Start\n(set: $x to 0)").filter(p => p.detail.kind === "removedVariable")
  .map(p => p.detail.id).sort(), ["flag", "greeting", "has_potion", "y"]);

console.log("Harlowe conversion, checking, preview and revision diff ok");

// prose in brackets with a colon is not a Harlowe file without StoryData
if (isStoryTwee(":: Start\n(psst: gyere ide)\n[[Igen->Start]]")) throw new Error("prose detected as Harlowe");
