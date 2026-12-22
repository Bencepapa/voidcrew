import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createScenePreviewStage, clearStage, stageBlur, stageHidden, stageMoves } from "./sceneStage";
import { StoryEngine } from "./storyEngine";
import { buildBundle } from "./storyParse";
import { runScene, sceneBeatTimes, sceneStateAt, skipScene, type SceneBeat } from "./storyScene";

function compareWithGame(beats: readonly SceneBeat[], samples: readonly number[]) {
  for (const ms of samples) {
    let time = 0;
    let game = runScene(beats, 0, false);
    const moves = [...game.moves];
    let imageMs = game.imageMs;
    let fadeMs = game.fadeMs;
    while (game.index < beats.length) {
      const beat = beats[game.index];
      if (beat.k === "wait") {
        if (time + beat.ms > ms) break;
        time += beat.ms;
      }
      const start = game.index + 1;
      game = runScene(beats, start, game.black, game.ambient, game.image);
      moves.push(...game.moves);
      const passed = beats.slice(start, game.index);
      if (passed.some(b => b.k === "image")) imageMs = game.imageMs;
      if (passed.some(b => b.k === "black")) fadeMs = game.fadeMs;
    }
    const lastLine = beats.slice(0, game.index).reverse().find(beat =>
      beat.k === "clear" || (beat.k === "line" && (beat.auto || game.index === beats.length)));
    const cursor = sceneStateAt(beats, ms);
    assert.deepEqual(
      [cursor.index, cursor.image, cursor.imageMs, cursor.black, cursor.fadeMs, cursor.ambient, cursor.moves, cursor.line],
      [game.index, game.image, imageMs, game.black, fadeMs, game.ambient, moves, lastLine?.k === "line" ? lastLine : undefined],
      `at ${ms} ms`,
    );
  }
  const { image, imageMs, black, fadeMs, ambient, moves } = skipScene(beats, 0, false);
  const end = sceneStateAt(beats, Infinity);
  assert.deepEqual([end.image, end.imageMs, end.black, end.fadeMs, end.ambient, end.moves], [image, imageMs, black, fadeMs, ambient, moves]);
}

const beats: SceneBeat[] = [
  { k: "image", src: "still", ms: 200 }, { k: "ambient", id: "wind" },
  { k: "sfx", id: "before" }, { k: "line", text: "First", auto: true },
  { k: "wait", ms: 100 }, { k: "line", text: "Second", auto: true },
  { k: "wait", ms: 100 }, { k: "clear" }, { k: "black", on: true, ms: 50 },
  { k: "sfx", id: "after" }, { k: "ambient" }, { k: "blur", amount: 1, ms: 100 },
  { k: "walk", cells: 2 }, { k: "notice", action: "join", who: "crew" },
  { k: "wait", ms: 200 }, { k: "image", ms: 150 }, { k: "line", text: "Last" },
];
assert.deepEqual(sceneBeatTimes(beats), [0, 0, 0, 0, 0, 100, 100, 200, 200, 200, 200, 200, 200, 200, 200, 400, 400]);
compareWithGame(beats, [0, 99, 100, 199, 200, 399, 400, 1000]);
compareWithGame([], [0, 1000]);
compareWithGame([{ k: "line", text: "Manual" }, { k: "wait", ms: 500 }], [0, 499, 500]);
assert.deepEqual(sceneStateAt(beats, 200, 100).sounds, ["after"]);
assert.deepEqual(sceneStateAt(beats, 199).sounds, []);
assert.deepEqual(sceneStateAt(beats, Infinity, 0).sounds, []);
assert.equal(sceneStateAt(beats, 200).line, undefined);
assert.equal(sceneStateAt(beats, 200).walk, 2);
assert.equal(sceneStateAt(beats, 200).preview, true);
assert.deepEqual(sceneStateAt(beats, 200).notices, [{ action: "join", who: "crew" }]);

const id = "nyito3";
const { bundle } = buildBundle([{ id, twee: readFileSync("src/game/story/fixtures/opening-3.twee", "utf8") }]);
for (const passage of ["Sotet", "Sir", "Simon", "Hugo", "Vege"]) {
  const engine = new StoryEngine(bundle, { has: () => 0, party: () => false });
  const scene = engine.testPassage(id, passage).view?.scene;
  assert.ok(scene?.length, passage);
  compareWithGame(scene, [...new Set(sceneBeatTimes(scene).flatMap(ms => [Math.max(0, ms - 1), ms, ms + 1]))]);
}

stageMoves([{ k: "hide", target: "game-hidden", on: true, ms: 0 }, { k: "blur", amount: 0.25, ms: 0 }], 0);
const stage = createScenePreviewStage();
stage.move({ k: "hide", target: "game-hidden", on: false, ms: 0 }, 0);
stage.move({ k: "hide", target: "preview-hidden", on: true, ms: 0 }, 0);
stage.move({ k: "blur", amount: 1, ms: 100 }, 100);
stage.show(150);
assert.deepEqual([...stageHidden()], ["preview-hidden"]);
assert.equal(stageBlur(5000), 0.5);
stage.clear();
assert.deepEqual([...stageHidden()], ["game-hidden"]);
assert.equal(stageBlur(5000), 0.25);
stageMoves([{ k: "hide", target: "game-hidden", on: false, ms: 0 }], 0);
clearStage();
