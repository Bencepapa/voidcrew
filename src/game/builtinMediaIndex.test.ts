import assert from "node:assert/strict";
import { assetFilePath, builtinKey } from "./builtinMediaIndex";
import { builtinAssetRevision, builtinIndexPath, builtinSource, parseBuiltinIndex, type BuiltinIndex } from "./builtinTextureIndex";
import { publishBuiltinAsset, type BuiltinUpload } from "./publishBuiltinTexture";
import { sharedRevisionWins } from "./sharedRevision";

const now = () => "2026-12-05T00:00:00Z";
const legacy = { rev: 1, textures: {}, restored: { sample: 1 }, future: { important: ["data"] } };
let head = parseBuiltinIndex(legacy, 1);
const first = head;
const objects = new Map<string, Blob | string>();
const store = {
  async readLatest() { return head; },
  async insert(path: string, value: Blob | string) {
    if (objects.has(path)) return "exists" as const;
    objects.set(path, value);
    if (path === builtinIndexPath(head.rev + 1)) head = parseBuiltinIndex(JSON.parse(String(value)), head.rev + 1);
    return "inserted" as const;
  },
};
const file = (role: string, ext: string, mime: string): BuiltinUpload => ({
  role, ext, mime, hash: "a".repeat(64), blob: new Blob([role]),
});
const image = {
  fields: { type: "decal", world: "fantasy", width: 32, height: 32, name: "Original", surface: "floor" },
  files: ["diffuse", "normal", "depth", "emissive", "surface"].map(role => file(role, "png", "image/png")),
};
const sound = {
  fields: { name: "Steps", format: "mp3", bytes: 42, duration: 1.2, category: "footstep", use: "snow", rate: 1, volume: 0.6 },
  files: [file("sound", "mp3", "audio/mpeg")],
};
const noPrompt = () => assert.fail("Different kinds must not conflict.");
const publishImage = (index: BuiltinIndex, rev: number, draft = image, ask: (rev: number) => boolean = noPrompt) =>
  publishBuiltinAsset(store, index, "images", "sample", rev, draft, ask, now);
const second = (await publishImage(first, 0))!;
const third = (await publishBuiltinAsset(store, first, "sounds", "sample", 0, sound, noPrompt, now))!;
assert.equal(builtinAssetRevision(third, "sample"), 1);
assert.equal(builtinAssetRevision(third, "sample", "images"), 2);
assert.equal(builtinAssetRevision(third, "sample", "sounds"), 3);
assert.equal(third.sounds?.sample.use, "snow");
assert.deepEqual(third.future, legacy.future);
assert.deepEqual(third.images?.sample, parseBuiltinIndex(second, 2).images?.sample);
const saved = objects.size;
const renamed = (await publishImage(third, 2, { ...image, fields: { ...image.fields, name: "Renamed" } }))!;
assert.equal(objects.size, saved + 1, "metadata-only edit reuses every immutable map");
assert.deepEqual(renamed.images?.sample.files, second.images?.sample.files);
const prompts: number[] = [];
assert.equal(await publishImage(third, 2, image, rev => { prompts.push(rev); return false; }), undefined);
assert.deepEqual(prompts, [4]);
const restored = (await publishBuiltinAsset(store, renamed, "images", "sample", 4, undefined, noPrompt, now))!;
assert.equal(restored.restoredMedia?.[builtinKey("images", "sample")], 5);
assert.equal(restored.images?.sample, undefined);
assert.equal(builtinAssetRevision(restored, "sample", "sounds"), 3);
assert.ok(objects.has(second.images?.sample.files.diffuse ?? ""));
assert.throws(() => parseBuiltinIndex({ ...third, sounds: { sample: {
  ...third.sounds?.sample, files: { sound: assetFilePath("sounds", "another-id", 3, "sound", "a".repeat(64), "mp3") },
} } }, 3), /Invalid built-in sounds entry/);

const repo = { hash: "current", changedAt: "2026-12-03T00:00:00Z" };
const baked = { ...second.images!.sample, baseHash: repo.hash };
assert.equal(builtinSource(repo, 2, baked)?.entry, baked);
assert.equal(builtinSource(repo, 2, baked, { rev: 5 }), undefined);
assert.equal(builtinSource({ hash: "modified", changedAt: now() }, 2, baked), undefined);
assert.equal(builtinSource(repo, 2, baked, { rev: 4, entry: renamed.images?.sample })?.local, baked);
assert.equal(sharedRevisionWins(2, 1), true);
assert.equal(sharedRevisionWins(1, 1), false);
assert.equal(sharedRevisionWins(1, 2), false);
