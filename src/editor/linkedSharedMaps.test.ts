import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "../game/mapFormat";

// (the game's modules read Vite's import.meta.glob / env: a stand-in is put in their place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { MAPS } = await import("../game/map");
const { registerBundledMap } = await import("./mapStore");
const { renewLinkedMaps } = await import("./linkedSharedMaps");

const file = (...to: string[]) => JSON.stringify({ name: "t", deck: 1, start: { x: 1, y: 1, facing: "E" }, layout: ["WWWWW", "W...W", "WWWWW"],
  exits: to.map((map, i) => ({ x: 1 + i, y: 1, to: { map } })) } as unknown as MapFile);
registerBundledMap("yard", "fantasy", file("crypt", "edited", "nowhere"));
registerBundledMap("crypt", "fantasy", file("yard"));
registerBundledMap("edited", "fantasy", file("yard"));

const asked: string[] = [];
const renew = async (map: { id: string }) => { asked.push(map.id); };
await renewLinkedMaps(MAPS.yard, id => id === "edited", renew);
assert.deepEqual(asked, ["crypt"], "not one with unsaved edits, nor one the repo does not have");
await renewLinkedMaps(MAPS.yard, id => id === "edited", renew);
assert.deepEqual(asked, ["crypt"], "asked once");
console.log("linkedSharedMaps ok");
