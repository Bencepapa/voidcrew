import assert from "node:assert/strict";
import { buildDialogueCatalog } from "../dialogueCatalogCore";
import { migrateState } from "./state";
import { storyItemWarnings, storyRevisionWarnings } from "./storyAuthorChecks";
import { buildStoryFromSources } from "./storyBundle";
import { StoryEngine } from "./storyEngine";
import { createStoryPreview, previewInitialState } from "./storyPreview";
import { isStoryTwee, mergeStorySources, storyNpcBindings } from "./storySources";

const plain = ":: StoryTitle\nDialogue\n:: Start\nText mentions @npc\n@shop\n@end";
assert.equal(isStoryTwee(plain), false);
assert.equal(isStoryTwee("@npc smith\n:: FileDatabase\nNo"), false);
assert.equal(isStoryTwee(":: StoryTitle\n@npc smith\n:: Start\nHello"), false);
assert.equal(isStoryTwee("\uFEFF:: FileData [meta] {\"position\":\"1,1\"}\r\n@kind global"), true);
assert.equal(isStoryTwee(":: Start\r  @NPC smith\rHello"), true);

const source = (id: string, twee: string) => ({ id, twee });
const bundled = source("npc-smith", ":: FileData\n@kind global\n:: Greeting\n@npc smith\nBundled");
const shared = source("npc-smith", bundled.twee.replace("Bundled", "Published"));
const draft = source("npc-smith", [
  ":: FileData", "@kind global", "@var visits = 0",
  ":: Greeting", "@npc smith", "@set visits += 1", "Draft", "[[Next->second/Exit]]",
].join("\n"));
const second = source("second", ":: Exit\n@npc visitor\nGoodbye");
const sources = mergeStorySources([bundled], [shared, second], [draft]);
assert.deepEqual(sources, [draft, second]);
assert.equal(mergeStorySources([bundled], [shared])[0], shared);
assert.equal(buildDialogueCatalog([source("npc-smith", plain)], [draft]).get("npc-smith")?.dialogue.title, "Dialogue");

const built = buildStoryFromSources(sources);
assert.equal(built.bundle.campaign, undefined);
assert.deepEqual(built.problems, []);
assert.deepEqual(storyNpcBindings(built.bundle, "smith1"), [{ file: "npc-smith", passage: "Greeting" }]);
assert.deepEqual(storyNpcBindings(built.bundle, "other"), []);
const host = { has: () => 0, party: () => false };
const engine = new StoryEngine(built.bundle, host);
assert.deepEqual(engine.startCampaign(), []);
assert.equal(engine.talk("smith").view?.text, "Draft");
assert.equal(engine.choose(0).view?.text, "Goodbye");

const changed = buildStoryFromSources(mergeStorySources(sources, [
  source("npc-smith", draft.twee.replace("@var visits = 0", "@var visits = 99\n@var flag")),
  source("new", ":: FileData\n@kind global\n@var ready = true"),
]));
const rebuilt = new StoryEngine(changed.bundle, host);
const migrated = migrateState(JSON.parse(JSON.stringify(engine.snapshot())));
assert.ok(migrated);
rebuilt.load(migrated);
assert.deepEqual(rebuilt.state.globals["npc-smith"], { visits: 1, flag: false });
assert.deepEqual(rebuilt.state.globals.new, { ready: true });
assert.deepEqual(rebuilt.state.visited, ["npc-smith/Greeting", "second/Exit"]);

const previous = source("revision", [
  ":: FileData", "@kind global", "@var old", "@var kept",
  ":: Start", "@npc smith", "[[Old passage]]",
  ":: Old passage", "@end", ":: Quest old-quest [quest]", "@fate carry",
].join("\n"));
const replacement = previous.twee.replaceAll("Old passage", "Renamed").replace("@var old", "@var new").replace("old-quest", "new-quest");
assert.deepEqual(storyRevisionWarnings(previous, replacement).map(p => [p.severity, p.file, p.passage, p.detail.kind, p.detail.id]), [
  ["warning", "revision", "Old passage", "removedPassage", "Old passage"],
  ["warning", "revision", "Quest old-quest", "removedPassage", "Quest old-quest"],
  ["warning", "revision", "FileData", "removedVariable", "old"],
  ["warning", "revision", "Quest old-quest", "removedQuest", "old-quest"],
]);
assert.deepEqual(storyRevisionWarnings(previous, previous.twee), []);

const previewFile = source("preview", [
  ":: FileData", "@kind global", "@var ready = false",
  ":: Start", "@npc smith", "@when has(ore) >= 2", "@if ready && has(ore) && party(mira)", "Ready",
  "@give key", "@endif", "[[Continue->Next]]",
  ":: Next", "@if has(key) && has(placed) && !has(absent)", "Next", "@endif",
  "[[Finish]] @if has(missing) > 0", "[[Finish]] @if has(absent) == 0",
  ":: Finish", "@end",
].join("\n"));
const previewBundle = buildStoryFromSources([previewFile]).bundle;
assert.deepEqual(storyItemWarnings(previewBundle, new Set(["ore", "placed"])).map(p => p.detail.id), ["missing"]);
const previewState = previewInitialState(previewBundle, previewFile.id);
const preview = createStoryPreview(previewBundle, previewState, "ore=2, placed", "mira");
assert.ok(preview.engine.debugSetVar("preview", "ready", true));
assert.equal(preview.start("preview", "Start").view?.text, "Ready");
assert.equal(preview.choose(0).view?.text, "Next");
assert.equal(previewState.globals.preview.ready, false);
console.log("story sources, author checks and preview ok");
