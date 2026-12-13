import assert from "node:assert/strict";
import { sceneAssetRefs } from "./sceneAssetRefs";
import { parseStoryFile } from "./storyParse";

const source = [
  ":: Scene", "@scene", "@image artwork", "@image off", '(after: 1s)[($ambient: "birds-forest")]',
  "@sfx switch", ":: Dialogue", "@image unused",
].join("\n");
const refs = sceneAssetRefs(parseStoryFile(source, "test"));
assert.deepEqual(refs.map(({ kind, id, passage }) => [kind, id, passage]), [
  ["image", "artwork", "Scene"], ["sound", "birds-forest", "Scene"], ["sound", "switch", "Scene"],
]);
assert.deepEqual(refs.map(ref => ref.line), [3, 5, 6]);
