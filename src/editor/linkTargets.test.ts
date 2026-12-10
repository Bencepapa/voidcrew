import assert from "node:assert/strict";
import { linkedMapIds, linkTargetOptions } from "./linkTargets";

const kripta1 = { id: "kripta-1", place: "Kripta", name: "Kripta 1" };
const heads = [
  { id: "kripta-1", revision: 1, title: "Kripta – Kripta 1" },
  { id: "kripta-2", revision: 3, title: "Kripta – Kripta 2" },
];

// a published map not opened this session is offered, itself is not
assert.deepEqual(linkTargetOptions([kripta1], heads, "kripta-1"), [{ id: "kripta-2", label: "Kripta - Kripta 2" }]);

// an opened copy is offered once, under the shared id - not its own
const copy = { id: "shared-abc", originId: "kripta-2", place: "Kripta", name: "Kripta 2" };
assert.deepEqual(linkTargetOptions([kripta1, copy], heads, "kripta-1").map((o) => o.id), ["kripta-2"]);

// editing a copy: its shared original is itself too
assert.deepEqual(linkTargetOptions([kripta1, copy], heads, "shared-abc").map((o) => o.id), ["kripta-1"]);

// a deleted shared map is left out
assert.deepEqual(linkTargetOptions([kripta1], heads, "kripta-1", new Set(["kripta-2"])), []);

assert.deepEqual(linkedMapIds({
  exits: [{ to: { map: "b" } }, {}], stairs: [{ to: { map: "a" } }, { to: { map: "b" } }], lifts: [{ to: "c" }],
}), ["a", "b", "c"]);
