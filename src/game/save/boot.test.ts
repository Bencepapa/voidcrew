import assert from "node:assert/strict";
import type { Meta } from "../meta";
import type { SaveGame } from "./saveFormat";

const storage = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } };
};
const local = storage(), session = storage();
Object.defineProperty(globalThis, "localStorage", { value: local, configurable: true });
Object.defineProperty(globalThis, "sessionStorage", { value: session, configurable: true });

const lists = ["crew", "benched", "timedStats", "looted", "revealed", "drops", "killed", "wisps", "salamanders", "flags", "fired", "attachments", "carried", "openDoors", "actors", "arrivals"];
const run = {
  ...Object.fromEntries(lists.map(key => [key, []])), now: 600_000, seed: 7, map: "a", pos: { x: 1, y: 2 }, dir: "N", elevation: 0, readyAt: {}, effects: {}, spells: {},
  operables: {}, actorsKey: "", nextSpawn: 1000, dusk: 0, alert: 0, alertLevel: 0, stance: null, fixtures: {}, powerOn: true, lightsUp: false, runStart: 0,
};
const save = { v: 1, id: "s", kind: "auto", at: 1, world: "fantasy", mapName: "A", urlMap: "a", playing: true, ship: null, mood: {}, meta: {}, run } as unknown as SaveGame;
session.setItem("voidcrew-load", JSON.stringify({ ...save, meta: { credits: 12, weapons: [], loadout: {} } }));
const boot = await import("./boot");
const { gameClock } = await import("../clock");
assert.equal(JSON.parse(local.getItem(boot.META_KEY)!).credits, 12, "the save's base is in place");
assert.equal(gameClock.now(), 600_000, "the clock is the save's, and stands");
gameClock.release();
assert.ok(gameClock.rate() === 1 && gameClock.now() >= 600_000 && gameClock.now() < 660_000, "until the level is there");
assert.equal(boot.bootRun("a")?.seed, 7);
assert.equal(boot.bootRun("b"), null, "another map opened: only the base is the save's");
assert.equal(session.getItem("voidcrew-load"), null, "loaded once");
boot.leaveForBoot(save, { credits: 3 } as Meta);
assert.equal(JSON.parse(session.getItem("voidcrew-load")!).meta.credits, 3);
