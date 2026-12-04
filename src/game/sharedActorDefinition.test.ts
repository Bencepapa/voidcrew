// Run: npx tsx src/game/sharedActorDefinition.test.ts
import assert from "node:assert/strict";
import { defaultActorView, type ActorRowRole } from "./actorSheets";
import { actorDefinitionOf, readActorDefinition, sharedActorSize } from "./sharedActorDefinition";

const roles: ActorRowRole[] = ["idle", "walk"];
const draft = {
  name: " Giant ", width: 200, height: 100, cols: 5, roles, offsets: [], normal: null, worldHeight: 1.65,
  directions: Array.from({ length: 8 }, (_, sector) => defaultActorView(5, sector)),
};
const body = { headroom: 0.9, step: 0.3 };

// draft -> published JSON -> read back: the size stays, also in the draft made again from it
for (const worldHeight of [0.1, 0.35, 1.65, 4]) {
  const read = readActorDefinition(JSON.parse(JSON.stringify(actorDefinitionOf({ ...draft, worldHeight }))))!;
  assert.equal(read.worldHeight, worldHeight);
  const { hasNormal, ...revised } = read;
  assert.equal(actorDefinitionOf({ ...revised, normal: hasNormal || null }).worldHeight, worldHeight);
  const size = sharedActorSize(read, body);
  assert.equal(size.height, worldHeight);
  assert.equal(size.eyeHeight, worldHeight * 0.8);
  assert.deepEqual(size.body, { headroom: Math.min(worldHeight, 1), step: 0.3 });
}
for (const worldHeight of [0, 0.09, 4.01, NaN]) {
  assert.equal(readActorDefinition(actorDefinitionOf({ ...draft, worldHeight })), undefined);
}
console.log("sharedActorDefinition ok");
