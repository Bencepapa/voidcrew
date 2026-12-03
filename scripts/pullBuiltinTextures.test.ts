import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { builtinFilePath, builtinIndexPath, emptyBuiltinIndex, mergeBuiltinIndex, type BuiltinTexture } from "../src/game/builtinTextureIndex";
import { pullBuiltinTextures, removeObsoleteBuiltinFiles } from "./pullBuiltinTextures";
import { assetFilePath, builtinKey, type BuiltinImage, type BuiltinSound } from "../src/game/builtinMediaIndex";

const root = await mkdtemp(join(tmpdir(), "voidcrew-builtin-test-"));
try {
  const id = "floor1";
  const ledger = { [id]: { hash: "repo", changedAt: "2026-12-03T00:00:00Z" } };
  const bytes = Buffer.from("map bytes");
  const diffuse = builtinFilePath(id, 1, "diffuse", createHash("sha256").update(bytes).digest("hex"));
  const entry: BuiltinTexture = {
    rev: 1, label: "Latest", kind: "floor", pixelArt: true, publishedAt: "2026-12-04T00:00:00Z", files: { diffuse },
  };
  let head = mergeBuiltinIndex(emptyBuiltinIndex(), id, entry);
  const requests: string[] = [];
  const source = {
    async listIndex() { return [{ name: `r${head.rev}.json` }]; },
    async get(path: string) {
      requests.push(path);
      if (path === builtinIndexPath(head.rev)) return Buffer.from(JSON.stringify(head));
      assert.equal(path, diffuse);
      return bytes;
    },
  };
  const empty = { indexRev: 0, textures: {} };
  await pullBuiltinTextures(root, ledger, empty, source, true);
  assert.deepEqual(requests.splice(0), [builtinIndexPath(1)]);
  const first = await pullBuiltinTextures(root, ledger, empty, source, false);
  assert.deepEqual(requests.splice(0), [builtinIndexPath(1), diffuse]);
  assert.equal(first.textures[id].baseHash, "repo");
  assert.equal(first.indexRev, 1);
  const asset = join(root, "public", diffuse);
  assert.deepEqual(await readFile(asset), bytes);
  head = mergeBuiltinIndex(head, id, { ...entry, label: "Renamed" });
  const second = await pullBuiltinTextures(root, ledger, first, source, false);
  assert.equal(second.textures[id].label, "Renamed");
  assert.deepEqual(requests.splice(0), [builtinIndexPath(2)]);
  head = mergeBuiltinIndex(head, id);
  const third = await pullBuiltinTextures(root, ledger, second, source, false);
  assert.deepEqual(third, { indexRev: 3, textures: {} });
  assert.deepEqual(requests.splice(0), [builtinIndexPath(3)]);
  await removeObsoleteBuiltinFiles(root, second, third);
  await assert.rejects(readFile(asset), { code: "ENOENT" });

  const hash = createHash("sha256").update(bytes).digest("hex");
  const imagePath = assetFilePath("images", id, 4, "diffuse", hash, "png");
  const soundPath = assetFilePath("sounds", id, 5, "sound", hash, "wav");
  const image: BuiltinImage = {
    rev: 4, publishedAt: entry.publishedAt, type: "portrait", purpose: "loading",
    name: "Loading", width: 400, height: 200, world: "fantasy", files: { diffuse: imagePath },
  };
  const sound: BuiltinSound = {
    rev: 5, publishedAt: entry.publishedAt, name: "Recorded", category: "effect",
    format: "wav", duration: 1, bytes: bytes.length, volume: 0.6, rate: 1, files: { sound: soundPath },
  };
  head = mergeBuiltinIndex(mergeBuiltinIndex(head, id, image, "images"), id, sound, "sounds");
  const mediaLedger = { ...ledger, [builtinKey("images", id)]: ledger[id], [builtinKey("sounds", id)]: ledger[id] };
  const mediaSource = {
    listIndex: source.listIndex,
    async get(path: string) {
      if (path === builtinIndexPath(head.rev)) return source.get(path);
      requests.push(path);
      assert.ok([imagePath, soundPath].includes(path));
      return bytes;
    },
  };
  const media = await pullBuiltinTextures(root, mediaLedger, third, mediaSource, false);
  assert.deepEqual(requests.splice(0), [builtinIndexPath(5), imagePath, soundPath]);
  assert.deepEqual(await readFile(join(root, "public", soundPath)), bytes);
  assert.equal(media.images?.[id].baseHash, "repo");
  await pullBuiltinTextures(root, mediaLedger, media, mediaSource, false);
  assert.deepEqual(requests.splice(0), [builtinIndexPath(5)]);
  head = mergeBuiltinIndex(head, id, undefined, "sounds");
  const restored = await pullBuiltinTextures(root, mediaLedger, media, mediaSource, false);
  assert.deepEqual(requests.splice(0), [builtinIndexPath(6)]);
  await removeObsoleteBuiltinFiles(root, media, restored);
  await assert.rejects(readFile(join(root, "public", soundPath)), { code: "ENOENT" });
  assert.deepEqual(await readFile(join(root, "public", imagePath)), bytes);
} finally {
  await rm(root, { recursive: true, force: true });
}
