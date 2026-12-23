import assert from "node:assert/strict";
import { createScenePreviewStage, previewGlass, stagedGlassFinish, stageMoves } from "./sceneStage";
import { checkSources } from "./storyCheck";
import { StoryEngine } from "./storyEngine";
import { setStoryGameBridge } from "./storyGameBridge";
import { runScene, sceneStateAt } from "./storyScene";

const prologue = ":: FileData\n@kind global\n\n";
const { bundle, problems } = checkSources([{ id: "glass", twee: prologue +
  ":: Crack [on]\n@on crack\n@glass crack 13 1 n\n\n" +
  ":: Break [on]\n@on break\n@scene\n@glass break 13 1 N\n@wait 1s\n@glass seal 13 1 N\n" }]);
assert.deepEqual(problems, []);
const engine = new StoryEngine(bundle, { has: () => 0, party: () => false });
const cell = { x: 13, y: 1 };
assert.deepEqual(engine.dispatch("crack"), [{ kind: "glass", action: "crack", cell, side: "N" }]);
const beats = engine.dispatch("break").find(effect => effect.kind === "window")?.scene;
assert.ok(beats);
const calls: unknown[] = [];
setStoryGameBridge({
  crew: () => [], stat: () => undefined, changeStat: () => {},
  join: () => false, leave: () => false, walk: () => 0, place: () => false, approach: () => {},
  glass: (action, at, side) => calls.push({ action, at, side }),
});
const preview = createScenePreviewStage();
const current = () => stagedGlassFinish(previewGlass(), cell, "N", "wired", "wired");
const first = runScene(beats, 0, false);
for (const move of sceneStateAt(beats, 0).moves) preview.move(move, 0);
preview.show(0);
assert.equal(current(), "broken");
assert.equal(stagedGlassFinish(previewGlass(), cell, "S", "wired", "wired"), "wired");
for (const move of runScene(beats, first.index + 1, false).moves) preview.move(move, 1000);
preview.show(1000);
assert.equal(current(), "wired");
assert.deepEqual(calls, [], "scene previews never call the live bridge");
preview.clear();
assert.equal(current(), "wired");
stageMoves(first.moves, 0);
assert.deepEqual(calls, [{ action: "break", at: cell, side: "N" }]);
setStoryGameBridge(null);

for (const args of ["", "smash 13 1 N", "crack 13 1", "seal 13 1 NE", "break 1.5 1 N",
  "break -1 1 N", "break 9007199254740992 1 E", "seal 13 1 N extra"]) {
  const { problems } = checkSources([{ id: "bad", twee: prologue + `:: Bad [on]\n@on test\n@glass ${args}\n` }]);
  assert.ok(problems.some(problem => problem.severity === "error" && problem.translation?.name === "glassSyntax"), args);
}
