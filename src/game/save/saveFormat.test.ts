import assert from "node:assert/strict";
import type { Meta } from "../meta";
import type { Crewmate } from "../types";
import { actorsKeyOf, crewSave, mergeMeta, newGameMeta, outdatedAutosaves, parseSave, restoredCrew, type SaveGame } from "./saveFormat";

const run = {
  now: 5, seed: 7, map: "a", pos: { x: 1, y: 2 }, dir: "N", elevation: 0, crew: [], benched: [], timedStats: [], readyAt: {}, effects: {}, spells: {},
  looted: [], revealed: [], drops: [], killed: [], wisps: [], salamanders: [], flags: [], fired: [], attachments: [], carried: [], openDoors: ["1,1"],
  operables: {}, actorsKey: "", actors: [], arrivals: [], nextSpawn: 1000, dusk: 0, alert: 0, alertLevel: 0, stance: null, fixtures: {},
  powerOn: true, lightsUp: false, runStart: 0,
};
const meta = { weapons: [], loadout: {} } as unknown as Meta;
const save = { v: 1, id: "s", kind: "manual", at: 1, world: "fantasy", mapName: "A", urlMap: "a", playing: true, ship: null, mood: {}, meta, run };
assert.equal(parseSave(save), save);
// a newer game's, and damaged ones
for (const bad of [null, 3, { ...save, v: 2 }, { ...save, world: "x" }, { ...save, meta: {} }, { ...save, run: undefined },
  { ...save, run: { ...run, looted: undefined } }, { ...save, run: { ...run, now: NaN } }, { ...save, run: { ...run, pos: undefined } }]) assert.equal(parseSave(bad), null);
// (what JSON and the database make of it is still a save)
assert.ok(parseSave(JSON.parse(JSON.stringify(save))));

// the crew: the saved numbers on the world's own members, in the saved order
const roster: Crewmate[] = [{ id: "a", name: "A", role: "R", hp: 10, maxHp: 10, en: 5, maxEn: 5 }, { id: "b", name: "B", role: "R", hp: 8, maxHp: 8, en: 5, maxEn: 5 }];
const hurt = [{ ...roster[1], hp: 2, name: "Old name" }, roster[0]].map(crewSave);
assert.deepEqual(restoredCrew([...hurt, { ...hurt[0], id: "gone" }], roster), [{ ...roster[1], hp: 2 }, roster[0]]);

// saved before the roster was made hardier: the new health, as hurt as it was (the downed stay down)
assert.deepEqual(restoredCrew([{ ...hurt[0], hp: 2, maxHp: 4 }, { ...hurt[1], hp: 0, maxHp: 5 }], roster).map(c => [c.hp, c.maxHp]), [[4, 8], [0, 10]]);

// the base: the save's, with the other world's story, party and automap as they are now
const then = { ...meta, credits: 5, storyStates: { fantasy: "then", scifi: "then" }, party: { fantasy: ["a"] }, automap: { fmap: "1" } } as unknown as Meta;
const now = { ...meta, credits: 90, storyStates: { fantasy: "now", scifi: "now" }, party: { scifi: ["z"] }, automap: { fmap: "2", later: "2", ship: "2" }, storyState: "older" } as unknown as Meta;
const merged = mergeMeta(then, now, "fantasy", id => id === "ship" ? "scifi" : "fantasy");
assert.equal(merged.credits, 5);
assert.deepEqual(merged.storyStates, { fantasy: "then", scifi: "now" });
assert.deepEqual(merged.party, { fantasy: ["a"], scifi: ["z"] });
assert.deepEqual(merged.automap, { fmap: "1", ship: "2" });
assert.equal("storyState" in merged, false);
// (a save from before the story began starts it again)
assert.deepEqual(mergeMeta(meta, now, "fantasy", () => undefined).storyStates, { scifi: "now" });

const row = (id: string, at: number, kind: SaveGame["kind"] = "auto", world: SaveGame["world"] = "fantasy") => ({ id, at, kind, world });
assert.deepEqual(outdatedAutosaves([row("1", 1), row("4", 4), row("2", 2), row("3", 3), row("m", 0, "manual"), row("s", 0, "auto", "scifi")], "fantasy"), ["1"]);

const spec = { actor: "wolf1", cell: { x: 1, y: 1 }, facing: "N" } as never;
assert.equal(actorsKeyOf({ actors: [spec] }), actorsKeyOf({ actors: [spec] }));
assert.notEqual(actorsKeyOf({ actors: [spec] }), actorsKeyOf({ actors: [] }));

// a new game: this world's own things are gone, the other world's stay
const played = {
  ...meta, credits: 90, stash: { ore: 3 }, depth: 4, runs: 9, story: ["story.x"], weapons: [{ id: 0, type: "rifle", level: 2 }, { id: 5, type: "bot", level: 1 }],
  loadout: { reese: [0, null], balzaali: [5, null] }, active: { reese: 1, balzaali: 1 }, nextId: 6, inventory: { v: 1 }, workshop: {},
  storyState: "old", storyStates: { fantasy: "f", scifi: "s" }, party: { fantasy: ["balzaali"] }, automap: { fmap: "1", ship: "2" },
} as unknown as Meta;
const own = (crew: string, weapon: string, map: string) => ({ crew: (id: string) => id === crew, weapon: (id: string) => id === weapon, map: (id: string) => id === map });
const fantasy = newGameMeta(played, "fantasy", own("balzaali", "bot", "fmap"));
assert.deepEqual(fantasy, {
  ...meta, credits: 0, stash: { ore: 3 }, depth: 4, runs: 9, story: [], weapons: [{ id: 0, type: "rifle", level: 2 }], loadout: { reese: [0, null] }, active: { reese: 1 },
  nextId: 6, storyStates: { scifi: "s" }, party: {}, automap: { ship: "2" },
});
const scifi = newGameMeta(played, "scifi", own("reese", "rifle", "ship"));
assert.deepEqual([scifi.stash, scifi.depth, scifi.runs, scifi.weapons.length, scifi.storyStates, scifi.automap], [{}, 0, 0, 1, { fantasy: "f" }, { fmap: "1" }]);
assert.ok(scifi.workshop && scifi.storyState && !scifi.inventory);
