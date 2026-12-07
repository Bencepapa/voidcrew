import assert from "node:assert/strict";
import { activeRestCall, REST_CALL_MS, tickRestCall } from "./creatureCalls";
import { LAND_MS, perchedRest, tickRest, type RestSpot, type RestWorld } from "./perchedCreatures";
import type { ActorState } from "./actors";
import { BUILTIN_CREATURES } from "./builtinCreatures";

const spot: RestSpot = { key: "branch", pose: "sit", cell: { x: 2, y: 1 }, world: { x: 2, y: 1, z: 1 }, slot: 0 };
const rest = perchedRest(spot, ["sit"], ["tree"], 0);
const raven = { id: 1, type: "raven", rest, hitAt: -1000, diedAt: null, cell: spot.cell } as ActorState;
const butterfly = { ...raven, id: 2, type: "butterfly" };
const world: RestWorld = {
  now: 0, party: null, noises: [], perches: [], spotOf: () => spot,
  random: () => 0.5,
  typeOf: (name) => BUILTIN_CREATURES[name as keyof typeof BUILTIN_CREATURES],
};

const actors = tickRest([raven, butterfly], world);
const due = actors[0].rest!.call!.nextAt;
assert.ok(due > 12000 && due < 29000);
assert.equal(actors[1], butterfly);
assert.equal(tickRest(actors, { ...world, now: due - 1 }), actors);

const calling = tickRest(actors, { ...world, now: due });
assert.equal(activeRestCall(calling[0].rest, due), due + REST_CALL_MS);
assert.equal(activeRestCall(calling[0].rest, due + REST_CALL_MS), undefined);
assert.equal(tickRestCall(calling[0].rest!.call, due + REST_CALL_MS, () => 0), calling[0].rest!.call);

const noise = { x: 2, y: 1, radius: 2 };
const startled = tickRest(actors, { ...world, now: due, noises: [noise] });
assert.equal(startled[0].rest!.mode, "startled");
assert.equal(startled[0].rest!.call, undefined);
assert.equal(activeRestCall(startled[0].rest, due), undefined);

const landing = [{ ...raven, rest: { ...rest, since: due } }];
assert.equal(tickRest(landing, { ...world, now: due + LAND_MS - 1 }), landing);
assert.ok(tickRest(landing, { ...world, now: due + LAND_MS })[0].rest!.call!.nextAt > due);
