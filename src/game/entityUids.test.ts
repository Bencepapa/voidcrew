import assert from "node:assert/strict";
import { movedIndices, sealUids, stampUids, uidsOf } from "./entityUids";

type File = { actors?: { actor: string; uid?: string }[]; props?: { prop: string; uid?: string; auto?: string }[] };
let made = 0;
const make = () => `new${++made}`;
const edit = (file: File, change: (file: File) => void) => {
  const next = stampUids(structuredClone(file));
  change(next);
  return sealUids(next, make);
};
const names = (file: File) => Object.fromEntries(uidsOf(file.actors ?? []).map((uid, i) => [file.actors![i].actor, uid]));

const old: File = { actors: [{ actor: "a" }, { actor: "b" }, { actor: "c" }] };
assert.deepEqual(names(old), { a: "0", b: "1", c: "2" });
// an edit that moves nothing writes nothing
assert.deepEqual(edit(old, () => {}), old);

// one put in the middle, one taken out: the others stay who they were
const inserted = edit(old, file => file.actors!.splice(1, 0, { actor: "x" }));
assert.deepEqual(names(inserted), { a: "0", x: "new1", b: "1", c: "2" });
assert.equal("uid" in inserted.actors![0], false);
const removed = edit(inserted, file => file.actors!.splice(0, 1));
assert.deepEqual(names(removed), { x: "new1", b: "1", c: "2" });
assert.equal("uid" in removed.actors![1], false, "back at its own place: told by it again");

// the number of one that is gone is not given again
const shorter = edit(old, file => file.actors!.pop());
assert.deepEqual(names(edit(shorter, file => file.actors!.push({ actor: "y" }))), { a: "0", b: "1", y: "new2" });

// a copy is someone else
assert.deepEqual(uidsOf(edit(old, file => file.actors!.push({ ...file.actors![1] })).actors!), ["0", "1", "2", "new3"]);

// the pieces of automatic roofs come and go: none
const roofed = edit({ props: [{ prop: "roof", auto: "slope-1" }, { prop: "chest" }] }, file => file.props!.splice(0, 0, { prop: "roof", auto: "slope-1" }));
assert.deepEqual(uidsOf(roofed.props!), [undefined, undefined, "1"]);

// a file edited by hand: still one each
assert.deepEqual(uidsOf([{ uid: "1" }, {}, { uid: "1" }]), ["1", "1x", "2"]);

assert.deepEqual(movedIndices({ 0: "a", 2: "c" }, ["p", "q", "r"], ["r", "s"]), { 0: "c" });
