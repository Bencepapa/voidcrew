import assert from "node:assert/strict";
import { groupMapManagerRows, mapManagerRows, splitMapTitle, type LocalMapRow } from "./mapManagerRows";

const bundled: LocalMapRow = { id: "gate", place: "Bástya", name: "Kapu", bundled: true, revision: 3, dirty: false };
const latest = { id: "gate", title: "Belváros – Északi kapu", revision: 4, saved_by: "Editor" };
const rows = (locals: LocalMapRow[], heads = [latest], activeId = "gate") => mapManagerRows(locals, heads, activeId, "No place", "Shared");

assert.deepEqual(splitMapTitle(latest.title), { place: "Belváros", name: "Északi kapu" });
assert.deepEqual(splitMapTitle("Old map"), { name: "Old map" });

const newer = rows([bundled]);
assert.equal(newer.length, 1);
assert.equal(newer[0].source, "shared");
assert.equal(newer[0].localId, undefined);
assert.equal(newer[0].newer, 4);
assert.equal(newer[0].head?.saved_by, "Editor");

const dirty = rows([{ ...bundled, dirty: true }]);
assert.equal(dirty.length, 2);
assert.equal(dirty.find(row => row.active)?.localId, bundled.id);
assert.equal(dirty.find(row => row.active)?.source, "local");
assert.deepEqual(groupMapManagerRows(dirty, "eszaki belvaros").map(([place]) => place), ["Belváros"]);
assert.deepEqual(groupMapManagerRows(dirty, "not a match"), []);

const loaded = { id: "shared-session", place: "Belváros", name: "Északi kapu", bundled: false, revision: 4, dirty: false, origin: latest };
const current = rows([bundled, loaded], [latest], loaded.id);
assert.equal(current.length, 1);
assert.equal(current[0].localId, loaded.id);
assert.equal(current[0].active, true);
assert.equal(current[0].newer, undefined);

const equal = rows([bundled], [{ ...latest, revision: 3 }]);
assert.equal(equal[0].source, "builtin");
assert.equal(equal[0].localId, bundled.id);
assert.equal(equal[0].newer, undefined);

const remote = rows([], [{ ...latest, title: "Old map" }]);
assert.equal(remote[0].place, "Shared");
assert.equal(remote[0].newer, undefined);

const local = rows([{ ...bundled, id: "new", place: "", bundled: false, revision: 0, dirty: true }], []);
assert.equal(local[0].source, "local");
assert.equal(local[0].place, "No place");
