import assert from "node:assert/strict";
import { register } from "node:module";
import type { DoorType } from "../../game/doorTypes";
import type { TextureSetId } from "../textureSets";
import type { WallKit } from "./walls";

// (the game's modules read Vite's import.meta.env, which plain node lacks: an empty one is put in their place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("../../game/mapFormat");
const { createDoorCells } = await import("./doorCells");

let made: string[] = [];
let disposed: string[] = [];
const material = (id: string) => ({ dispose: () => { disposed.push(id); } });
const createKit = (id: TextureSetId) => {
  made.push(id);
  return { id, wallMat: material(id), sideMat: material(id), textures: [], slots: [] } as unknown as WallKit;
};
const map = parseMap("doors", {
  name: "", deck: 0, layout: ["WWWWWWW", "W..D..W", "WWWWWWW", "W..D..W", "WWWWWWW"], start: { x: 1, y: 1, facing: "E" },
  doors: [{ x: 3, y: 1, kind: "standard", facing: "E", type: "gate" }, { x: 3, y: 3, kind: "standard", facing: "E" }],
});
let gate: DoorType = { name: "Gate", leaf: "liftdoor1", frame: "doorframe1", motion: "swing", hinge: "left", swingTo: "front", angle: 90 };
const doors = createDoorCells({ getMap: () => map, typeOf: id => id === "gate" ? gate : undefined, createKit });
const typed = doors.read(3, 1), plain = doors.read(3, 3);
assert.equal(typed.frameKit, plain.frameKit, "doors alike share a kit");
assert.deepEqual(made.sort(), ["door1", "doorframe1", "liftdoor1"]);

// the type now splits: the two halves get kits of their own, and wear the leaf's
made = [];
gate = { ...gate, motion: "split" };
const split = doors.read(3, 1);
assert.equal(doors.halvesOf(split.leafKit)?.size, 2);
assert.deepEqual(made, ["liftdoor1", "liftdoor1"]);
doors.sweep();
assert.deepEqual(disposed, []);

// back to the plain leaf: what only this door wore goes
gate = { ...gate, leaf: "door1", motion: "swing" };
assert.equal(doors.read(3, 1).leafKit, plain.leafKit);
doors.sweep();
assert.deepEqual([...new Set(disposed)], ["liftdoor1"]);
assert.equal(doors.hasSplit(), false);
assert.equal([...doors.kits()].length, 2);

// new files of a texture: a fresh kit, the old one kept until no door wears it
disposed = [];
doors.renew(new Set(["doorframe1"]));
const again = doors.read(3, 1);
assert.notEqual(again.frameKit, plain.frameKit);
doors.sweep();
assert.deepEqual(disposed, []);
assert.equal(doors.read(3, 3).frameKit, again.frameKit);
doors.sweep();
assert.deepEqual([...new Set(disposed)], ["doorframe1"]);
