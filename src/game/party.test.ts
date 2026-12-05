// Run: npx tsx src/game/party.test.ts
import assert from "node:assert/strict";
import { MAX_PARTY, allKnownCrew, joinParty, joinPartyFor, leaveParty, leavePartyOf, normalizeParty } from "./party";

assert.equal(MAX_PARTY, 4);
assert.deepEqual(normalizeParty("fantasy", undefined), ["balzaali"], "the others join through the story");
assert.deepEqual(normalizeParty("fantasy", ["skeleton", "skeleton", "nope", "balzaali"]), ["skeleton", "balzaali"]);
assert.deepEqual(normalizeParty("fantasy", ["aldra"]), ["balzaali"], "an older save's crew is gone");
assert.deepEqual(normalizeParty("scifi", []), ["reese", "lyn", "orion", "kell"]);
assert.deepEqual(joinParty("fantasy", ["balzaali"], "skeleton"), ["balzaali", "skeleton"]);

const roster = ["a", "b", "c", "d", "e"];
assert.deepEqual(joinPartyFor(roster, ["a"], "b"), ["a", "b"]);
assert.equal(joinPartyFor(roster, ["a", "b", "c", "d"], "e"), null, "four slots");
assert.equal(joinPartyFor(roster, ["a"], "a"), null, "already in");
assert.equal(joinPartyFor(roster, ["a"], "x"), null, "unknown");

assert.deepEqual(leavePartyOf(["a", "b"], "a"), ["b"]);
assert.equal(leavePartyOf(["a"], "a"), null, "never empty");
assert.equal(leavePartyOf(["a", "b"], "c"), null, "not a member");

assert.deepEqual(joinParty("scifi", ["reese"], "lyn"), ["reese", "lyn"]);
assert.equal(joinParty("scifi", ["reese"], "balzaali"), null, "another world's crew is unknown");
assert.deepEqual(leaveParty(["reese", "lyn"], "lyn"), ["reese"]);
assert.ok(allKnownCrew().includes("balzaali") && allKnownCrew().includes("reese"));

console.log("party ok");
