// Run: npx tsx src/game/sharedActorDefinition.test.ts
import assert from "node:assert/strict";
import { defaultActorView, type ActorRowRole } from "./actorSheets";
import { ACTOR_ELEVATION_MAX, actorDefinitionOf, readActorDefinition, sharedActorSize } from "./sharedActorDefinition";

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
// flight height and stance: kept through publish and revise; the defaults (walking, harmless) are not written,
// so an older definition reads as before
{
  const plain = actorDefinitionOf({ ...draft, elevation: 0, neutral: false });
  assert.ok(!("elevation" in plain) && !("neutral" in plain), "the defaults are left out");
  assert.equal(readActorDefinition(plain)?.elevation, undefined);
  const bat = readActorDefinition(JSON.parse(JSON.stringify(actorDefinitionOf({ ...draft, elevation: 0.6, neutral: true }))))!;
  assert.equal(bat.elevation, 0.6);
  assert.equal(bat.neutral, true);
  const { hasNormal, ...revised } = bat;
  assert.deepEqual(actorDefinitionOf({ ...revised, normal: hasNormal || null }), actorDefinitionOf({ ...draft, elevation: 0.6, neutral: true }));
  assert.equal(readActorDefinition({ ...bat, elevation: ACTOR_ELEVATION_MAX })?.elevation, ACTOR_ELEVATION_MAX);
  for (const elevation of [-0.1, ACTOR_ELEVATION_MAX + 0.01, NaN, "1"]) {
    assert.equal(readActorDefinition({ ...bat, elevation }), undefined, `elevation ${elevation} is refused`);
  }
  assert.equal(readActorDefinition({ ...bat, neutral: "yes" }), undefined);
  assert.ok(!("wide" in actorDefinitionOf({ ...draft, wide: false })));
  assert.equal(readActorDefinition(JSON.parse(JSON.stringify(actorDefinitionOf({ ...draft, wide: true }))))?.wide, true);
  assert.equal(readActorDefinition({ ...bat, wide: 1 }), undefined);
  // a decor creature (ambient) and a hanging row
  assert.ok(!("ambient" in actorDefinitionOf({ ...draft, ambient: false })));
  assert.equal(readActorDefinition(JSON.parse(JSON.stringify(actorDefinitionOf({ ...draft, ambient: true }))))?.ambient, true);
  assert.equal(readActorDefinition({ ...bat, ambient: "yes" }), undefined);
}
const socket = { id: "handR", cols: [{ u: .2, v: .7 }], frames: { "1:2": { u: .4, v: .6 } } };
const attachment = { id: "sword", socket: "handR", item: "sword", onDeath: "drop" as const };
const effect = { id: "flame", socket: "handR", kind: "flame" as const };
const fields = { sockets: [socket], attachments: [attachment], effects: [effect] };
const written = actorDefinitionOf({ ...draft, ...fields });
assert.deepEqual(readActorDefinition(JSON.parse(JSON.stringify(written))), written);
const tolerant = readActorDefinition({
  ...written,
  sockets: [null, { ...socket, frames: { ...socket.frames, "2:0": { u: .5, v: .5 } } }],
  attachments: [null, { ...attachment, id: "broken", scale: "large" }, attachment],
  effects: [{ ...effect, kind: "invalid" }, effect],
});
assert.deepEqual(tolerant, written);
assert.deepEqual(readActorDefinition({ ...written, attachments: [] })?.attachments, []);
assert.equal(readActorDefinition({ ...written, attachments: "invalid" })?.attachments, undefined);
console.log("sharedActorDefinition ok");
