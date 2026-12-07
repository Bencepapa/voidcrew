import assert from "node:assert/strict";
import { builtinIndexPath, emptyBuiltinIndex, parseBuiltinIndex, type BuiltinIndex } from "./builtinTextureIndex";
import { publishBuiltinTexture } from "./publishBuiltinTexture";
import type { PerchSpec } from "./perches";

const now = () => "2026-12-04T00:00:00Z";
const a = { role: "diffuse" as const, hash: "a".repeat(64), blob: new Blob(["a"]) };
const b = { role: "depth" as const, hash: "b".repeat(64), blob: new Blob(["b"]) };
const perches: PerchSpec[] = [{ id: "margin", pose: "sit", tags: ["field"], capacity: 1, area: { u0: .1, v0: .1, u1: .6, v1: .8 }, density: 3 }];
const draft = { kind: "floor" as const, label: "Stone", pixelArt: true, files: [a, b], perches };
const saved = new Map<string, Blob | string>();
let head = emptyBuiltinIndex();
let reads = 0;
const store = {
  async readLatest() { reads++; return head; },
  async insert(path: string, value: Blob | string) {
    if (saved.has(path)) return "exists" as const;
    saved.set(path, value);
    if (path === builtinIndexPath(head.rev + 1)) head = parseBuiltinIndex(JSON.parse(value as string), head.rev + 1);
    return "inserted" as const;
  },
};
const noPrompt = () => assert.fail("Unrelated edits must merge without a conflict prompt.");
const publish = (index: BuiltinIndex, id: string, base: number, change = draft, ask: (rev: number) => boolean = noPrompt) =>
  publishBuiltinTexture(store, index, id, base, change, ask, now);

const initial = head;
const first = (await publish(head, "floor1", 0))!;
assert.equal(saved.size, 3);
assert.deepEqual(first.textures.floor1.perches, perches);
const second = (await publish(initial, "floor2", 0))!;
assert.equal(reads, 1);
assert.deepEqual(second.textures.floor1, parseBuiltinIndex(JSON.parse(JSON.stringify(first)), 1).textures.floor1);
assert.ok(second.textures.floor2);
const before = saved.size;
const third = (await publish(second, "floor1", 1, { ...draft, label: "New label", perches: [] }))!;
assert.equal(saved.size, before + 1);
assert.deepEqual(third.textures.floor1.perches, []);
assert.deepEqual(third.textures.floor1.files, first.textures.floor1.files);
const asked: number[] = [];
assert.equal(await publish(second, "floor1", 1, draft, rev => { asked.push(rev); return false; }), undefined);
assert.deepEqual(asked, [3]);
const fourth = (await publish(third, "floor1", 3, {
  ...draft, files: [a, { ...b, hash: "c".repeat(64), blob: new Blob(["c"]) }],
}))!;
assert.equal(fourth.textures.floor1.files.diffuse, first.textures.floor1.files.diffuse);
assert.notEqual(fourth.textures.floor1.files.depth, first.textures.floor1.files.depth);
const fifth = (await publishBuiltinTexture(store, fourth, "floor1", 4, undefined, noPrompt, now))!;
assert.equal(fifth.textures.floor1, undefined);
assert.equal(fifth.restored.floor1, 5);
assert.ok(saved.has(first.textures.floor1.files.diffuse));
assert.ok(saved.has(builtinIndexPath(1)));
