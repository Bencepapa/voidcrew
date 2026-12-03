import assert from "node:assert/strict";
import { definitionRevisionOf, mergeDefinitionHeads, withDefinitionHead } from "./sharedDefinitionRevisions";

const builtIn = new Map([
  ["first", { rev: 2, definition: "one" }],
  ["second", { rev: 3, definition: "two" }],
]);
const received = new Map([
  ["second", { rev: 2, definition: "stale" }],
  ["new", { rev: 1, definition: "new" }],
  ["first", { rev: 4, definition: "updated" }],
]);
assert.deepEqual([...mergeDefinitionHeads(builtIn, received)], [
  ["first", { rev: 4, definition: "updated" }],
  ["second", { rev: 3, definition: "two" }],
  ["new", { rev: 1, definition: "new" }],
]);
assert.equal(mergeDefinitionHeads(builtIn, new Map([["first", { rev: 2, definition: "duplicate" }]])).get("first"), builtIn.get("first"));
assert.equal(definitionRevisionOf("/shared/prop/r19/"), 19);
assert.deepEqual(withDefinitionHead(String)("chair", "/shared/prop/r20/"), { definition: "chair", rev: 20 });
