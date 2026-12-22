import assert from "node:assert/strict";
import { register } from "node:module";
import type { DoorType } from "../game/doorTypes";

// (the game's modules read Vite's import.meta.env, which plain node lacks: an empty one is put in their place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { value: {
  getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => { stored.set(key, value); }, removeItem: (key: string) => { stored.delete(key); },
}, configurable: true });
const { bundledDefinitions } = await import("../game/sharedBuiltins");
const doors = await import("./sharedDoorTypes");

const id = "fantasy_door_00000000-0000-4000-8000-000000000001";
const fresh = "fantasy_door_00000000-0000-4000-8000-000000000002";
const gate: DoorType = { name: "Gate", leaf: "fantasygate1", frame: "fantasydoorframe1", motion: "rise", hinge: "left", swingTo: "front", angle: 90 };
(bundledDefinitions.door as Record<string, unknown>)[id] = { definition: gate, rev: 1 };
doors.installBundledDoors();
const changes: string[][] = [];
doors.onSharedDoorsChanged(ids => { changes.push([...ids]); });
assert.equal(doors.doorType(id)?.motion, "rise");

// the draft of a published type shows at once, and only what is seen or heard of it is a change
doors.saveDoorDraft({ id, world: "fantasy", definition: { ...gate, name: "Big gate" } });
assert.deepEqual(changes, []);
doors.saveDoorDraft({ id, world: "fantasy", definition: { ...gate, motion: "swing" } });
assert.equal(doors.doorType(id)?.motion, "swing");
assert.deepEqual(changes, [[id]]);
// (the catalog keeps what is published)
assert.equal(doors.getDoorCatalog().find(entry => entry.id === id)?.definition.motion, "rise");

doors.discardDoorDraft(id);
assert.equal(doors.doorType(id)?.motion, "rise");
assert.deepEqual(changes, [[id], [id]]);

// a new type's draft is on no map yet
doors.saveDoorDraft({ id: fresh, world: "fantasy", definition: gate });
assert.equal(doors.doorType(fresh), undefined);
assert.equal(changes.length, 2);
