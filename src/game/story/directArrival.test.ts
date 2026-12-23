import assert from "node:assert/strict";
import { mapArrived, openDirectly, takeHeldArrival } from "./directArrival";

assert.equal(mapArrived("a", false), true, "a journey is heard, wandering or not");
openDirectly("b");
assert.equal(mapArrived("b", false), false);
assert.equal(takeHeldArrival("a"), false);
assert.equal(takeHeldArrival("b"), true, "Play starts what waited");
assert.equal(takeHeldArrival("b"), false, "once");
openDirectly("c");
assert.equal(mapArrived("c", true), true, "a player's page holds nothing");
openDirectly("d");
mapArrived("d", false);
assert.equal(mapArrived("e", false), true, "only the map that was opened");
assert.equal(takeHeldArrival("d"), false, "left behind");
openDirectly("e");
assert.equal(mapArrived("f", false), true, "gone elsewhere first");
assert.equal(mapArrived("e", false), true, "and then come to by a journey");
console.log("directArrival ok");
