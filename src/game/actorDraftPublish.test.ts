import assert from "node:assert/strict";
import { checkActorDraftPublication } from "./actorDraftPublish";
import { defaultActorView, type ActorRowRole } from "./actorSheets";

const draft = {
  name: " Test NPC ", diffuse: true, width: 100, height: 70, cols: 5, worldHeight: 0.8,
  roles: ["idle", "walk", "walk", "attack", "hit", "die", "wreck"] as ActorRowRole[],
  directions: Array.from({ length: 8 }, (_, sector) => defaultActorView(5, sector)),
  offsets: [], normal: null,
};
assert.deepEqual(checkActorDraftPublication({ ...draft, name: " ", diffuse: null, width: 0 }).issues, ["name", "sheet"]);
assert.deepEqual(checkActorDraftPublication({ ...draft, width: 101, name: "" }).issues, ["name", "grid"]);
assert.deepEqual(checkActorDraftPublication({ ...draft, roles: draft.roles.map(() => "unused") }).issues, ["idle"]);
assert.deepEqual(checkActorDraftPublication({ ...draft, roles: ["idle", "idle", ...draft.roles.slice(2)] }).issues, ["idle"]);
assert.deepEqual(checkActorDraftPublication({ ...draft, directions: [] }).issues, ["definition"]);
const ready = checkActorDraftPublication(draft);
assert.deepEqual(ready.issues, []);
assert.equal(ready.definition?.name, "Test NPC");
assert.equal(ready.definition?.offsets.length, 35);
