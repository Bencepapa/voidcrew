import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { MapFile } from "../mapFormat";
import { setSharedTuning } from "../../render/textureTuning";
import { storyFile, withStorySet } from "./storySets";

const read = (id: string) => JSON.parse(readFileSync(`src/maps/fantasy/${id}.json`, "utf8")) as MapFile;
const CEMETERY = "copy-9c2fb7ce-9855-41ca-9b2d-bedd9cc5b437", CRYPT = "copy-33133162-7b23-4509-b7dc-781fa1be6042";
const dressed = read(CEMETERY);
assert.equal(withStorySet(CEMETERY, dressed), dressed, "a dressed map stays as it is");

// the store's copy: by day, without the set, the party looking down the path
const bare: MapFile = { ...dressed, timeOfDay: "day", start: { ...dressed.start, facing: "W" }, textures: { ...dressed.textures, sky: "hegyek" },
  props: dressed.props?.filter(prop => !prop.id?.startsWith("opening-")) };
const again = withStorySet(CEMETERY, bare);
assert.equal(again.timeOfDay, "night");
assert.equal(again.start.facing, "S");
assert.equal(again.textures?.sky, "hegyek-ejjel");
assert.equal(again.props?.length, dressed.props?.length);

const filled = { ...bare, layers: { ...bare.layers, floor: undefined } } as MapFile;
const warn = console.warn;
console.warn = () => undefined;
assert.equal(withStorySet(CEMETERY, filled), filled, "no grave: the map as it is");
console.warn = warn;

const crypt = read(CRYPT);
assert.equal(withStorySet(CRYPT, crypt), crypt);
assert.ok(withStorySet(CRYPT, { ...crypt, sounds: undefined }).sounds?.some(sound => sound.sample === "wind-whistle"));
// a wall of another kind is no window, on a dressed crypt either: it gets the hole. Another opening stays
const isEnd = (face: { x: number; y: number; face: string }) => face.x === 10 && face.y === 6 && face.face === "S";
const HOLED = crypt.faceTextures?.find(isEnd)?.texture;
const walled = (file: MapFile, texture: string) => ({ ...file, faceTextures: file.faceTextures?.map(face => isEnd(face) ? { ...face, texture } : face) });
const windowOf = (file: MapFile) => file.faceTextures?.filter(isEnd).map(face => face.texture);
assert.deepEqual(windowOf(withStorySet(CRYPT, walled({ ...crypt, sounds: [] }, "another-wall"))), [HOLED]);
assert.deepEqual(windowOf(withStorySet(CRYPT, walled(crypt, "another-wall"))), [HOLED]);
setSharedTuning("a-crack", { skyBehind: true });
assert.deepEqual(windowOf(withStorySet(CRYPT, walled({ ...crypt, sounds: [] }, "a-crack"))), ["a-crack"]);

// the gravedigger has been: a whole wall, no wind, whatever copy it is
for (const file of [crypt, walled({ ...crypt, sounds: [] }, "a-crack")]) {
  const mended = storyFile(CRYPT, file, true);
  assert.equal(windowOf(mended)?.length, 1);
  assert.ok(!["a-crack", HOLED].includes(windowOf(mended)?.[0]));
  assert.ok(!mended.sounds?.some(sound => sound.sample === "wind-whistle"));
}
assert.equal(storyFile(CRYPT, crypt, false), crypt);
assert.equal(withStorySet("another", bare), bare);
console.log("storySets ok");
