import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { MapFile } from "../mapFormat";
import { withStorySet } from "./storySets";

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
// a wall of another kind on a bare crypt is no window: it gets the hole
const HOLED = crypt.faceTextures?.find(face => face.x === 10 && face.y === 6 && face.face === "S")?.texture;
const walled = (file: MapFile) => ({ ...file, faceTextures: file.faceTextures?.map(face => face.x === 10 && face.y === 6 && face.face === "S" ? { ...face, texture: "another-wall" } : face) });
const windowOf = (file: MapFile) => file.faceTextures?.filter(face => face.x === 10 && face.y === 6 && face.face === "S").map(face => face.texture);
assert.deepEqual(windowOf(withStorySet(CRYPT, walled({ ...crypt, sounds: [] }))), [HOLED]);
assert.deepEqual(windowOf(withStorySet(CRYPT, walled(crypt))), ["another-wall"], "chosen on the dressed map: it stays");
assert.equal(withStorySet("another", bare), bare);
console.log("storySets ok");
