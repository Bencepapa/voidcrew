// Run: npx tsx src/game/story/storyScene.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildBundle } from "./storyParse";
import { StoryEngine } from "./storyEngine";
import { clearStage, stageCamera, stageHidden, stageMoves, stageObjects } from "./sceneStage";
import { checkStory } from "./storyCheck";
import { resolveSceneImage, runScene, skipScene, type SceneBeat } from "./storyScene";
import { deserializeState, serializeState } from "./state";

const lookupImage = (id: string) => id === "shared-still" ? { url: "https://assets.example/still.webp" } : undefined;
assert.equal(resolveSceneImage("shared-still", lookupImage, "/game/"), "https://assets.example/still.webp");
assert.equal(resolveSceneImage("nyito3-1", lookupImage, "/game/"), "/game/story/nyito3-1.webp");

const TWEE = `:: Intro [on]
@on map_entered
@scene
@once
@black on
- Ezt nem hiszem el!
@sfx hammer
@wait 1.5
@black off 2
@as balzaali
Elegem van ebből!
Mássz ki!
[[Simon->Simon]]
[[Hugo->Hugo]]

:: Simon
@name skeleton Simon
@goto Say

:: Say
@as skeleton
{name:skeleton} vagyok.

:: Hugo
@name skeleton Hugo
@goto Say

:: Talk
@npc smith
Plain
dialogue.
`;

const { bundle, problems } = buildBundle([{ id: "intro", twee: `:: FileData\n@kind global\n\n${TWEE}` }]);
assert.deepEqual(problems.filter((p) => p.severity === "error"), []);
const make = () => new StoryEngine(bundle, { has: () => 0, party: () => false });

// an [on] @scene passage opens as a window without @window, with its beats in order
const engine = make();
const effects = engine.dispatch("map_entered", "x");
const window = effects.find((e) => e.kind === "window");
assert.ok(window && window.kind === "window");
assert.deepEqual(window.scene, [
  { k: "black", on: true, ms: 0 },
  { k: "line", text: "- Ezt nem hiszem el!" },
  { k: "sfx", id: "hammer" },
  { k: "wait", ms: 1500 },
  { k: "black", on: false, ms: 2000 },
  { k: "line", speaker: "balzaali", text: "Elegem van ebből!" },
  { k: "line", speaker: "balzaali", text: "Mássz ki!" },
]);
assert.equal(engine.canSave(), false);

// the choice stays in scene mode, renames, and fills the name in
const picked = engine.choose(0).view!;
assert.deepEqual(picked.scene, [{ k: "line", speaker: "skeleton", text: "Simon vagyok." }]);
assert.equal(picked.text, "Simon vagyok.");
assert.equal(picked.ended, true);
engine.endDialogue();
assert.equal(engine.canSave(), true);
assert.equal(deserializeState(serializeState(engine.state))!.names!.skeleton, "Simon");

// a @goto inside the scene keeps collecting beats
const other = make();
other.dispatch("map_entered", "x");
assert.deepEqual(other.choose(1).view!.scene, [{ k: "line", speaker: "skeleton", text: "Hugo vagyok." }]);

// an ordinary talk has no beats
assert.equal(make().talk("smith").view!.scene, undefined);

// the player stops at lines and waits; skipping keeps only the screen's last state
const beats = window.scene as SceneBeat[];
assert.deepEqual(runScene(beats, 0, false), { index: 1, black: true, fadeMs: 0, imageMs: 0, sounds: [], moves: [] });
assert.deepEqual(runScene(beats, 2, true), { index: 3, black: true, fadeMs: 0, imageMs: 0, sounds: ["hammer"], moves: [] });
assert.deepEqual(runScene(beats, 4, true), { index: 5, black: false, fadeMs: 2000, imageMs: 0, sounds: [], moves: [] });
assert.deepEqual(skipScene(beats, 1, true), { index: beats.length, black: false, fadeMs: 0, imageMs: 0, sounds: [], moves: [] });

// bad syntax is reported
const bad = buildBundle([{ id: "b", twee: ":: FileData\n@kind global\n\n:: A\n@black maybe\n@wait x\n@sfx\n@as a b\n@name x\n" }]);
assert.equal(bad.problems.filter((p) => p.severity === "error").length, 5);

// Harlowe timing and sound: blocks in time order, nested ones from the outer; go-to moves on
const harlowe = buildBundle([{ id: "h", twee: readFileSync("src/game/story/fixtures/opening-1.twee", "utf8") }]);
assert.deepEqual(harlowe.problems.filter((p) => p.severity === "error"), []);
assert.deepEqual(checkStory(harlowe.bundle).filter((p) => p.message.startsWith("Unreachable")), []);
const timed = new StoryEngine(harlowe.bundle, { has: () => 0, party: () => false });
timed.startCampaign();
const opened = timed.dispatch("map_entered", "opening-grave").find((e) => e.kind === "window");
assert.ok(opened && opened.kind === "window" && opened.scene);
assert.deepEqual(opened.scene.slice(0, 6), [
  { k: "ambient" }, { k: "camera", pose: { forward: 0, side: 0, h: -0.38, pitch: 85, yaw: 0, fov: 70 }, ms: 0 }, { k: "black", on: true, ms: 0 }, { k: "ambient", id: "birds-forest" },
  { k: "wait", ms: 2000 }, { k: "line", speaker: "balzaali", text: "Ezt nem hiszem el!", auto: true },
]);
assert.equal(opened.choices.length, 2);
assert.equal(opened.scene.reduce((sum, b) => sum + (b.k === "wait" ? b.ms : 0), 0), 13000 + 18000);
const first = runScene(opened.scene, 0, false);
assert.equal(first.ambient, "birds-forest");
assert.equal(runScene(opened.scene, first.index + 1, first.black, first.ambient).index, 6);
const end = timed.choose(1).view!;
assert.equal(timed.state.names!.skeleton, "Hugo");
assert.deepEqual(end.scene!.filter((b) => b.k === "line").map((b) => b.k === "line" && b.text),
  ["Legyen, óhajod szerint, Mester!", "Úgy is lesz, Hugo! És most ne a szád járjon, hanem a kezed!"]);
const nested = buildBundle([{ id: "n", twee: ':: StoryData\n{"format":"Harlowe"}\n\n:: A\n@npc a\n@scene\n(after: 1s)[egy(after: 2s)[három]]\n(after: 2s)[kettő]\n' }]);
assert.deepEqual(new StoryEngine(nested.bundle, { has: () => 0, party: () => false }).talk("a").view!.scene!
  .flatMap((b): (string | number)[] => b.k === "wait" ? [b.ms] : b.k === "line" ? [b.text] : []), [1000, "egy", 1000, "kettő", 1000, "három"]);

// the test opening has no @once: every arrival on the grave map plays it again, a saved game included
const again = new StoryEngine(harlowe.bundle, { has: () => 0, party: () => false }, timed.snapshot());
assert.ok(again.dispatch("map_entered", "opening-grave").some((e) => e.kind === "window"));

// the second opening's light commands become beats
const lit = buildBundle([{ id: "l", twee: [":: FileData", "@kind global", "", ":: a", "@npc a", "@scene", "@glow rays=2 source=lantern time=1", "@blur 0.5 2", "szia", ""].join("\n") }]);
assert.deepEqual(lit.problems, []);
assert.deepEqual(new StoryEngine(lit.bundle, { has: () => 0, party: () => false }).talk("a").view!.scene!.filter((b) => b.k === "glow" || b.k === "blur"),
  [{ k: "glow", glow: { rays: 2, source: "lantern" }, ms: 1000 }, { k: "blur", amount: 0.5, ms: 2000 }]);

// camera and prop moves reach the stage and blend; clearing gives the game's camera back
stageMoves(first.moves, 0);
assert.equal(stageCamera(0)!.to!.pitch, 85);
// a skipped scene still leaves the loop it started (or stopped) in place
assert.equal(skipScene([{ k: "ambient", id: "wind" }], 0, false).ambient, "wind");
assert.equal(skipScene([{ k: "ambient" }], 0, false, undefined, "wind").ambient, undefined);
// @clear takes no time and no cursor state
assert.equal(runScene([{ k: "clear" }, { k: "wait", ms: 5 }], 0, false).index, 1);
const lid = skipScene(opened.scene, 0, false).moves.filter((m) => m.k === "object");
stageMoves([{ ...lid[0], ms: 1000 }], 0);
assert.equal(stageObjects(500)[0][1].side, 0.31);
clearStage();
assert.equal(stageCamera(0), undefined);

// still pictures and kept-away props: the cursor carries the picture, a skip lands on the last one, hiding outlasts clearStage
const stills = buildBundle([{ id: "s", twee: [":: FileData", "@kind global", "", ":: a [on]", "@on map_entered", "@scene", "@hide digger", "@image one", "@image two 1.5", "szia", "@image off 2", "@show digger", ""].join("\n") }]);
assert.deepEqual(checkStory(stills.bundle).filter((p) => p.severity === "error"), []);
const stillOpened = new StoryEngine(stills.bundle, { has: () => 0, party: () => false }).dispatch("map_entered", "x").find((e) => e.kind === "window");
const stillBeats = stillOpened!.scene!.filter((b) => !(b.k === "hide" && !b.on));
assert.deepEqual(stillBeats.map((b) => b.k), ["hide", "image", "image", "line", "image"]);
const firstStill = runScene(stillBeats, 0, false);
assert.equal(firstStill.image, "two");
assert.equal(firstStill.imageMs, 1500);
assert.equal(runScene(stillBeats, 4, false, undefined, "two").image, undefined);
assert.equal(skipScene(stillBeats, 0, false).image, undefined);
assert.equal(skipScene(stillBeats.slice(0, 3), 0, false).image, "two");
stageMoves(firstStill.moves, 0);
assert.ok(stageHidden().has("digger"));
clearStage();
assert.ok(stageHidden().has("digger"));
stageMoves([{ k: "hide", target: "digger", on: false, ms: 0 }], 0);
assert.equal(stageHidden().size, 0);

console.log("storyScene tests passed");

// @place: the party is put on a cell; steps written before it no longer count, those after it do
{
  const beats = [{ k: "walk", cells: 2 }, { k: "place", at: { x: 28, y: 28, facing: "E" } }, { k: "walk", cells: 1 }] as const;
  for (const cursor of [runScene(beats, 0, false), skipScene(beats, 0, false)]) {
    assert.deepEqual(cursor.place, { x: 28, y: 28, facing: "E" });
    assert.equal(cursor.walk, 1);
  }
}

// `NAME (mood): text`: how the line is said, without its accents; a bracket elsewhere is only text
{
  const { bundle: moody } = buildBundle([{ id: "moods", twee: `:: FileData
@kind global

:: Talk [on]
@on map_entered x
@scene
BALZAALI (dühös): Elég!
BALZAALI: Szóval (mint mondtam): elég.
` }]);
  const shown = new StoryEngine(moody, { has: () => 0, party: () => false }).dispatch("map_entered", "x").find(effect => effect.kind === "window");
  assert.deepEqual(shown?.kind === "window" && shown.scene, [
    { k: "line", speaker: "balzaali", mood: "duhos", text: "Elég!" },
    { k: "line", speaker: "balzaali", text: "Szóval (mint mondtam): elég." },
  ]);
}
