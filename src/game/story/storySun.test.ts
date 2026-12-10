import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { testStoryWanted, isTestStoryFile } from "../../story/tesztsztori-switch";
import { clearStage, createScenePreviewStage, resetStageSun, stageMoves, stageSun } from "./sceneStage";
import { StoryEngine } from "./storyEngine";
import { buildBundle } from "./storyParse";
import { runScene } from "./storyScene";
import { applyEdit, buildTimeline } from "./storyTimeline";

const id = "tesztsztori-pointandclick";
const twee = readFileSync(new URL("../../story/tesztsztori-pointandclick.twee", import.meta.url), "utf8");
const scene = ":: FileData\n@kind global\n\n:: Opening [on]\n@on map_entered scene\n@scene\n@sun .5 2\nA line.\n@sun 0\n";
const { bundle, problems } = buildBundle([{ id, twee }, { id: "scene", twee: scene }]);
assert.deepEqual(problems, []);
assert.ok(isTestStoryFile(id));
assert.ok(testStoryWanted(`?mode=adventure&map=${id}`, null));
assert.equal(testStoryWanted(`?map=${id}&story=off`, null), false);

const engine = new StoryEngine(bundle, { has: () => 0, party: () => false });
for (let visit = 0; visit < 2; visit++) {
  assert.deepEqual(engine.dispatch("area_entered", `${id}:kelet`), [{ kind: "sun", amount: 1, ms: 30000 }]);
  assert.deepEqual(engine.dispatch("area_entered", `${id}:nyugat`), [{ kind: "sun", amount: 0, ms: 30000 }]);
}

const beats = engine.dispatch("map_entered", "scene").find(effect => effect.kind === "window")?.scene;
assert.ok(beats);
const cursor = runScene(beats, 0, false);
assert.deepEqual(cursor.moves, [{ k: "sun", amount: 0.5, ms: 2000 }]);
assert.deepEqual(runScene(beats, cursor.index + 1, false).moves, [{ k: "sun", amount: 0, ms: 0 }]);
assert.equal(buildTimeline({ scene: beats }).tracks.camera[0].durMs, 2000);
assert.match(applyEdit(":: Opening\n(after: 1s)[\n@sun .5 2\n]\n", { passage: "Opening", kind: "duration", durationMs: 1250, blockIndex: 0, lineIndex: 1 }), /@sun \.5 1\.25/);
stageMoves(cursor.moves, 1000);
assert.equal(stageSun(2000), 0.25);
clearStage();
assert.equal(stageSun(3000), 0.5);
stageMoves([{ k: "sun", amount: 1, ms: 2000 }], 3000);
assert.equal(stageSun(4000), 0.75);
stageMoves([{ k: "sun", amount: 0, ms: 2000 }], 4000);
assert.equal(stageSun(5000), 0.375);
const preview = createScenePreviewStage();
preview.move(cursor.moves[0], 0);
preview.show(1000);
assert.equal(stageSun(20000), 0.25);
preview.clear();
assert.equal(stageSun(5000), 0.375);
resetStageSun();
assert.equal(stageSun(5000), 0);

for (const invalid of ["", "later", "-0.1", "1.1", "NaN", "down -1", "up 1 extra"]) {
  const { problems } = buildBundle([{ id: "bad", twee: `:: FileData\n@kind global\n\n:: Test [on]\n@on map_entered\n@sun ${invalid}\n` }]);
  assert.ok(problems.some(problem => problem.translation?.name === "sunSyntax"), invalid);
}
