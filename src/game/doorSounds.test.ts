// Run: npx tsx src/game/doorSounds.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "./mapFormat";

// (the game's modules read Vite's import.meta.env, which plain node lacks: an empty one is put in their place)
register("data:text/javascript," + encodeURIComponent(`
  export async function load(url, context, nextLoad) {
    const result = await nextLoad(url, context);
    if (result.source && !url.includes("node_modules")) {
      result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
    }
    return result;
  }`), import.meta.url);
const { doorSoundFor, doorSoundIds, readDoorSounds, resolveDoorSounds, unknownDoorSounds } = await import("./doorSounds");
const { readDoorType } = await import("./doorTypes");
const { parseMap } = await import("./mapFormat");
const { mapSharedRefs } = await import("./mapSharedRefs");
const { emitDoorSound, subscribeDoorSounds } = await import("./doorSoundEvents");

const base = (doors: readonly unknown[]): MapFile => ({
  name: "t", deck: 1, start: { x: 1, y: 1, facing: "E" },
  layout: ["WWWWW", "W.D.W", "WWWWW"], doors,
} as unknown as MapFile);

// ---- reading

assert.equal(readDoorSounds(undefined), undefined, "nothing given: nothing kept");
assert.equal(readDoorSounds("hammer"), undefined);
assert.equal(readDoorSounds([]), undefined);
assert.equal(readDoorSounds({}), undefined, "an empty setting is no setting");
assert.equal(readDoorSounds({ open: "", close: "  ", locked: 5, unlock: null }), undefined, "blank and junk ids are no sounds");
assert.deepEqual(readDoorSounds({ open: " hammer ", unlock: "fantasy_sound_0b8c1f6e-1111-4222-8333-444455556666", doorbell: "x" }),
  { open: "hammer", unlock: "fantasy_sound_0b8c1f6e-1111-4222-8333-444455556666" }, "ids are trimmed; what is not a kind is left");
assert.equal(readDoorSounds({ open: "x".repeat(100) })!.open!.length, 60, "a long id is cut to 60");

// a door type carries its sounds; one without them has no such field at all
const type = { name: "Door", leaf: "door1", frame: "doorframe1", motion: "swing", hinge: "left", swingTo: "front", angle: 90 };
assert.deepEqual(readDoorType({ ...type, sounds: { open: "hammer", close: "" } }), { ...type, sounds: { open: "hammer" } });
assert.deepEqual(readDoorType({ ...type, sounds: { close: " " } }), type, "an all-blank setting is dropped");
assert.deepEqual(readDoorType(JSON.parse(JSON.stringify(readDoorType({ ...type, sounds: { locked: "hammer" } })))), { ...type, sounds: { locked: "hammer" } });

// ---- resolving: the door's own setting, else its type's, else nothing

const defaults = { sounds: { open: "a", close: "b", locked: "c", unlock: "d" } };
assert.deepEqual(resolveDoorSounds({}, defaults), defaults.sounds, "a door with nothing of its own takes every sound of its type");
assert.deepEqual(resolveDoorSounds({ sounds: { open: "x" } }, defaults), { open: "x", close: "b", locked: "c", unlock: "d" }, "a kind at a time");
assert.deepEqual(resolveDoorSounds({ sounds: { unlock: "y" } }, undefined), { unlock: "y" }, "no type: only the door's own");
assert.deepEqual(resolveDoorSounds({}, undefined), {}, "nothing anywhere");
assert.deepEqual(resolveDoorSounds({ sounds: { open: "x" } }, { sounds: { open: "a", locked: "c" } }), { open: "x", locked: "c" });

// ---- what plays for a kind

assert.deepEqual(doorSoundFor({}, defaults, "open"), { sample: "a" });
assert.deepEqual(doorSoundFor({ sounds: { open: "x" } }, defaults, "open"), { sample: "x" });
assert.equal(doorSoundFor({}, { motion: "slide" }, "open"), undefined, "a plain door without a sample is silent");
assert.equal(doorSoundFor({}, { motion: "split" }, "locked"), undefined, "the built-in slide is for moving only");
assert.deepEqual(doorSoundFor({}, { motion: "split" }, "open"), { slide: true }, "two leaves without a sample keep the built-in slide");
assert.deepEqual(doorSoundFor({}, { motion: "split" }, "close"), { slide: true });
assert.deepEqual(doorSoundFor({ sounds: { close: "x" } }, { motion: "split" }, "close"), { sample: "x" }, "a sample of its own replaces the slide");
assert.deepEqual(doorSoundFor({}, undefined, "close"), undefined);

// ---- a map file: read, cleaned, and never a reason to rebuild the scene

{
  const map = parseMap("own", base([{ x: 2, y: 1, kind: "standard", facing: "E", sounds: { open: "hammer", close: 3, locked: " " } }]));
  assert.deepEqual(map.doors?.[0].sounds, { open: "hammer" });
  const none = parseMap("none", base([{ x: 2, y: 1, kind: "standard", facing: "E", sounds: {} }]));
  assert.equal(none.doors?.[0].sounds, undefined);
  const plain = parseMap("plain", base([{ x: 2, y: 1, kind: "standard", facing: "E" }]));
  assert.equal(plain.doors?.[0].sounds, undefined, "an old map has no door sounds");
  const resounding = parseMap("resound", base([{ x: 2, y: 1, kind: "standard", facing: "E", sounds: { open: "hammer", unlock: "hammer" } }]));
  assert.equal(resounding.structureKey, plain.structureKey, "a door's sounds are heard, not built");
  const textured = parseMap("tex", base([{ x: 2, y: 1, kind: "standard", facing: "E", leafTexture: "door1" }]));
  assert.notEqual(textured.structureKey, plain.structureKey, "(a door's texture is built)");
  assert.deepEqual(JSON.parse(JSON.stringify(resounding.doors?.[0].sounds)), { open: "hammer", unlock: "hammer" }, "kept as written");
}

// ---- the editor's door edit: set, replaced whole, cleared

{
  const { updateDoor } = await import("../editor/mapEdits");
  const file = base([]);
  Reflect.deleteProperty(file, "doors");
  updateDoor(file, { x: 2, y: 1 }, { kind: "standard", facing: "E" }, { sounds: { open: "hammer" } });
  assert.deepEqual(file.doors, [{ x: 2, y: 1, kind: "standard", facing: "E", sounds: { open: "hammer" } }]);
  updateDoor(file, { x: 2, y: 1 }, { kind: "standard", facing: "E" }, { sounds: { locked: "hammer" } });
  assert.deepEqual(file.doors?.[0].sounds, { locked: "hammer" }, "the new setting replaces the old one");
  updateDoor(file, { x: 2, y: 1 }, { kind: "standard", facing: "E" }, { sounds: undefined });
  assert.equal(file.doors?.[0].sounds, undefined, "undefined clears it: the door type's sounds again");
  assert.deepEqual(Object.keys(file.doors![0]), ["x", "y", "kind", "facing"]);
}

// ---- the samples to load, and the unknown ones

{
  assert.deepEqual(doorSoundIds(undefined), []);
  assert.deepEqual(doorSoundIds({ open: "a", unlock: "b" }), ["a", "b"]);
  const doors = [
    { cell: { x: 1, y: 1 }, sounds: { open: "hammer" } },
    { cell: { x: 2, y: 1 }, sounds: { open: "hammer", locked: "gone_sound_0123" } },
    { cell: { x: 3, y: 1 } },
  ];
  assert.deepEqual(unknownDoorSounds(doors, id => id === "hammer"), [{ cell: { x: 2, y: 1 }, kind: "locked", id: "gone_sound_0123" }]);
  assert.deepEqual(unknownDoorSounds(doors, () => true), []);
  assert.deepEqual(unknownDoorSounds(undefined, () => false), []);
}

// ---- a map references the shared sounds its doors play: their own, and their door type's once it is loaded

{
  const shared = "fantasy_sound_0b8c1f6e-1111-4222-8333-444455557777";
  const door = "fantasy_door_0b8c1f6e-1111-4222-8333-444455558888";
  const map = {
    width: 2, height: 1,
    doors: [{ type: door, cell: { x: 0, y: 0 }, kind: "standard", facing: "N" }, { cell: { x: 1, y: 0 }, kind: "standard", facing: "N", sounds: { open: shared, close: "hammer" } }],
  } as unknown as import("./types").GameMap;
  const none = mapSharedRefs(map, { propTextures: () => [], doorTextures: () => [] });
  assert.deepEqual([...none.sounds], [shared], "the door's own; a built-in sample is not a shared one");
  assert.deepEqual([...none.doors], [door]);
  const loaded = mapSharedRefs(map, {
    propTextures: () => [], doorTextures: () => [],
    doorSounds: id => (id === door ? ["scifi_sound_0b8c1f6e-1111-4222-8333-444455559999", undefined, "hammer"] : []),
  });
  assert.deepEqual([...loaded.sounds].sort(), [shared, "scifi_sound_0b8c1f6e-1111-4222-8333-444455559999"].sort());
}

// ---- the game's word of a locked door reaches whoever listens, and only them

{
  const heard: unknown[] = [];
  const off = subscribeDoorSounds(event => heard.push(event));
  emitDoorSound({ x: 3, y: 4 }, "locked");
  off();
  emitDoorSound({ x: 3, y: 4 }, "unlock");
  assert.deepEqual(heard, [{ cell: { x: 3, y: 4 }, kind: "locked" }]);
}

console.log("doorSounds.test: ok");
