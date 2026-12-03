import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { builtinFilePath, builtinIndexPath, emptyBuiltinIndex, mergeBuiltinIndex, type BuiltinTexture } from "../src/game/builtinTextureIndex";
import { pullBuiltinTextures, removeObsoleteBuiltinFiles } from "./pullBuiltinTextures";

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
} finally {
  await rm(root, { recursive: true, force: true });
}
