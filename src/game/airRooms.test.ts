import { strict as assert } from "node:assert";
import { createAirRooms } from "./airRooms";
import { airWindows } from "./airWindows";
import { register } from "node:module";
import type { MapFile } from "./mapFormat";
import { parseAction } from "./story";

// Map parsing uses the Vite registries in the bundled game.
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("./mapFormat");

const file: MapFile = {
  name: "Air rooms",
  deck: 0,
  layout: ["WWWWW", "W.D.W", "WWWWW"],
  start: { x: 1, y: 1, facing: "E" },
  doors: [{ x: 2, y: 1, facing: "E", kind: "standard", offset: 0.42 }],
  layers: { vacuum: { legend: { "v": 1 }, rows: [".....", "...v.", "....."] } },
  faceTextures: [{ x: 1, y: 1, face: "N", level: 0, texture: "broken_window" }],
};
const left = { x: 1, y: 1 };
const right = { x: 3, y: 1 };
const map = parseMap("air-rooms", file);
const closed = new Set<string>();
const open = new Set(["2,1"]);
const air = createAirRooms();

assert.equal(map.vacuumAt?.(3, 1), true);
assert.equal(map.vacuumAt?.(1, 1), false);
assert.equal(parseMap("air-rooms", { ...file, vacuum: true }).vacuum, true);
air.rebuild(map, closed);
assert.equal(air.airAt(left), 1);
assert.equal(air.airAt(right), 0);
air.rebuild(map, open);
assert.equal(air.airAt(left), 2 / 3, "the edge-mounted door cell belongs to the left compartment");
assert.equal(air.airAt(right), air.airAt(left));
air.rebuild(map, closed);
assert.equal(air.airAt(right), 2 / 3, "closing keeps the mixed air in both compartments");

const glazing = (id: string) => id === "broken_window" ? { skyBehind: true, glass: "broken" as const } : undefined;
const breaches = airWindows(map, glazing);
assert.deepEqual(breaches, [{ cell: left, side: "N", height: 0.5, area: 1, finish: "broken" }]);
air.setBreaches(breaches);
air.tick(1);
assert.ok(air.airAt(left) < 2 / 3);
assert.equal(air.airAt(right), 2 / 3);
assert.equal(air.vents()[0].air, air.airAt(left));
air.tick(10);
assert.equal(air.airAt(left), 0);
assert.deepEqual(air.vents(), []);
assert.ok(air.vacuumCells().some(c => c.x === left.x && c.y === left.y));

air.rebuild({ ...map, airSupply: true }, closed);
air.setBreaches(breaches);
air.tick(5);
assert.equal(air.airAt(left), 0, "the supply can't fill a room with an open breach");
air.setBreaches([]);
air.tick(10);
assert.ok(air.airAt(left) > 0 && air.airAt(left) < 1);
air.tick(30);
assert.equal(air.airAt(left), 1);
assert.deepEqual(air.vacuumCells(), []);

const wideBreach = createAirRooms();
wideBreach.rebuild(map, closed);
wideBreach.setBreaches([breaches[0], { ...breaches[0], side: "W" }]);
wideBreach.tick(1);
const smallBreach = createAirRooms();
smallBreach.rebuild(map, closed);
smallBreach.setBreaches(breaches);
smallBreach.tick(1);
assert.ok(wideBreach.airAt(left) < smallBreach.airAt(left));
assert.deepEqual(parseAction("break-glass: 13, 1, n"), { kind: "break-glass", cell: { x: 13, y: 1 }, side: "N" });
assert.deepEqual(parseAction("seal-breach:13,1,N"), { kind: "seal-breach", cell: { x: 13, y: 1 }, side: "N" });
assert.equal(parseAction("break-glass:13,1"), null);
assert.equal(parseAction("seal-breach:13,1,X"), null);
console.log("airRooms: ok");

const { createAtmosphere } = await import("./atmosphere");
const { evaluatePlates, initialOperableState, operate, operableLinks } = await import("./operables");
const { validateMap } = await import("../editor/validate");
const { registerMapWorld } = await import("./worlds");
const { default: crewQuarters } = await import("../maps/scifi/deck0-crew.json");
const crewFile = crewQuarters as MapFile;
const deck = parseMap("deck0-crew", crewFile);
const crewWindow = { cell: { x: 13, y: 1 }, side: "N" as const };
const atmosphere = createAtmosphere();
atmosphere.sync(deck, closed, "visit");
assert.ok(atmosphere.hasWindow(crewWindow.cell, crewWindow.side));
assert.ok(deck.airSupply && deck.items?.some(item => item.item === "oxygen_canister"));
assert.deepEqual(deck.windowShots, { hits: 2, chance: 0.5 });
assert.ok(!deck.triggers?.some(trigger => trigger.x === 13 && trigger.y === 1));
assert.equal(atmosphere.shot(crewWindow, () => 0.5), undefined);
assert.equal(atmosphere.shot(crewWindow, () => 0), "crack-glass");
assert.equal(atmosphere.change("crack-glass", crewWindow.cell, "N"), true);
assert.equal(atmosphere.finish(crewWindow.cell, "N"), "cracked");
atmosphere.tick(1);
assert.deepEqual(atmosphere.vents(), []);
assert.equal(atmosphere.airAt(crewWindow.cell), 1);
assert.equal(atmosphere.shot(crewWindow, () => 0), "break-glass");
assert.equal(atmosphere.change("break-glass", crewWindow.cell, "N"), true);
assert.equal(atmosphere.change("crack-glass", crewWindow.cell, "N"), false);
assert.equal(atmosphere.shot(crewWindow, () => 0), undefined);
atmosphere.tick(1);
assert.ok(atmosphere.vents().length > 0);
assert.equal(atmosphere.change("seal-breach", crewWindow.cell, "N"), true);
assert.equal(atmosphere.finish(crewWindow.cell, "N"), undefined, "restores the original wired glass");
assert.deepEqual(atmosphere.vents(), []);
assert.equal(atmosphere.shot(crewWindow, () => 0), "crack-glass", "seal clears counted hits");
atmosphere.change("crack-glass", crewWindow.cell, "N");
atmosphere.sync(deck, closed, "restart");
assert.equal(atmosphere.finish(crewWindow.cell, "N"), undefined);
assert.equal(atmosphere.shot(crewWindow, () => 0), "crack-glass", "a fresh load clears counted hits");
assert.equal(parseAction("crack-glass:13,1,n")?.kind, "crack-glass");
assert.equal(parseAction("crack-glass:13,1,wrong"), null);
assert.equal(parseMap("deck0-crew", { ...crewFile, windowShots: undefined }).windowShots, undefined);

const context = { now: 0, party: crewWindow.cell, doorOpen: () => false };
const stepped = evaluatePlates(deck, initialOperableState(), context);
const windowEffects = (effects: typeof stepped.effects) => effects.filter(effect => effect.type === "window");
assert.deepEqual(windowEffects(stepped.effects), [{ type: "window", action: "break", ...crewWindow }]);
const leftTrap = evaluatePlates(deck, stepped.state, { ...context, party: { x: 13, y: 2 } });
assert.deepEqual(windowEffects(leftTrap.effects), []);
assert.deepEqual(windowEffects(evaluatePlates(deck, leftTrap.state, context).effects), []);
assert.ok(operableLinks(deck).some(link => link.kind === "window" && link.to.x === 13 && link.to.y === 0.5));

assert.ok(!validateMap(deck).some(problem => problem.code === "operableWindowMissing"));
const noGlass = parseMap("crew-no-glass", { ...crewFile, faceTextures: [] });
assert.equal(validateMap(noGlass).find(problem => problem.code === "operableWindowMissing")?.severity, "error");
registerMapWorld("fantasy-crew", "fantasy");
const fantasy = parseMap("fantasy-crew", crewFile);
assert.equal(fantasy.windowShots, undefined);
assert.equal(validateMap(fantasy).find(problem => problem.code === "operableWindowMissing")?.severity, "error");

const controls = parseMap("crew-controls", { ...crewFile, props: [
  { prop: "plate1", x: 13, y: 1, at: "center", operable: { targets: [{ kind: "window", x: 13, y: 1, side: "N", action: "crack" }] } },
  { prop: "button1", x: 13, y: 2, at: "E", operable: { targets: [{ kind: "window", x: 13, y: 1, side: "N", action: "seal" }] } },
] });
const pressed = evaluatePlates(controls, initialOperableState(), context);
assert.deepEqual(windowEffects(pressed.effects), [{ type: "window", action: "crack", ...crewWindow }]);
const released = evaluatePlates(controls, pressed.state, { ...context, party: { x: 13, y: 2 } });
assert.deepEqual(windowEffects(released.effects), [], "a plate release never changes glass");
const button = operate(controls, released.state, "button1@13,2:E", context);
assert.deepEqual(windowEffects(button.effects), [{ type: "window", action: "seal", ...crewWindow }]);
