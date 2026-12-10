import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { confirmMapRemoval } from "./confirmMapRemoval";
import { pullSharedMaps } from "./pullSharedMaps";

const root = await mkdtemp(join(tmpdir(), "voidcrew-pull-maps-"));
const mapRoot = join(root, "src", "maps");
const worldDir = join(mapRoot, "fantasy");
const bundledFile = join(worldDir, "test-map.json");
const catalog: Parameters<typeof pullSharedMaps>[2] = { maps: { fantasy: { "test-map": 4 } } };
const restoredBody = { layout: ["###"], name: "Restored map" };
const deletion = { id: "test-map", revision: 5, title: "Test map", saved_by: "Editor", saved_at: "2026-12-10T12:00:00Z" };
let migrationsApplied = false;
let revision = 4;
let deleted = false;
let catalogWrites = 0;
const request = async (path: string) => {
  const url = new URL(path, "http://mock");
  assert.equal(url.searchParams.get("world"), "eq.fantasy");
  switch (url.pathname) {
    case "/rest/v1/void_map_heads":
      return Response.json(deleted ? [] : [{ id: "test-map", revision }]);
    case "/rest/v1/void_map_tombstones":
      assert.equal(url.searchParams.get("select"), "id,revision,title,saved_by,saved_at");
      return !migrationsApplied ? Response.json({ code: "PGRST205" }, { status: 404 })
        : Response.json(deleted ? [deletion] : []);
    case "/rest/v1/void_maps":
      assert.equal(url.searchParams.get("revision"), "eq.6");
      return Response.json([{ body: restoredBody }]);
    default: throw new Error(`Unexpected request ${path}`);
  }
};
let answer: string | undefined;
let tty = false;
let prompts = 0;
let output = "";
const pull = (dryRun = false) => pullSharedMaps(root, "fantasy", catalog, {
  request, dryRun, release: false, saveCatalog: async () => { catalogWrites++; },
  confirmRemoval: async (world, tombstone) => {
    assert.equal(world, "fantasy");
    assert.deepEqual(tombstone, deletion);
    prompts++;
    const input = Object.assign(new PassThrough(), { isTTY: tty });
    const stdout = new PassThrough();
    stdout.on("data", chunk => { output += chunk.toString(); });
    const result = confirmMapRemoval(world, tombstone, input, stdout);
    input.end(answer);
    return result;
  },
});

try {
  await mkdir(worldDir, { recursive: true });
  await writeFile(bundledFile, "{}");
  await pull();
  assert.equal(catalogWrites, 0);
  assert.equal(existsSync(bundledFile), true);

  migrationsApplied = true;
  revision = 5;
  deleted = true;
  await pull(true);
  assert.equal(catalogWrites, 0);
  assert.equal(prompts, 0);
  assert.equal(existsSync(bundledFile), true);

  await pull();
  assert.match(output, /Kept map fantasy\/test-map because stdin is not a TTY/);
  tty = true;
  for (const response of ["n\n", "\n", undefined]) {
    output = "";
    answer = response;
    await pull();
    for (const metadata of ["fantasy/test-map", deletion.title, deletion.saved_by, deletion.saved_at, "[y/N]"]) {
      assert.ok(output.includes(metadata), output);
    }
    assert.equal(output.split("[y/N]").length, 2);
    assert.equal(existsSync(bundledFile), true);
    assert.deepEqual(catalog.maps.fantasy, { "test-map": 4 });
    assert.equal(catalog.retiredMaps, undefined);
    assert.equal(catalogWrites, 0);
  }
  assert.equal(prompts, 4);

  answer = "YES\n";
  await pull();
  assert.equal(prompts, 5);
  assert.equal(existsSync(bundledFile), false);
  assert.deepEqual(catalog.maps.fantasy, {});
  assert.deepEqual(catalog.retiredMaps, { fantasy: { "test-map": 5 } });
  await pull();
  assert.equal(prompts, 5);
  assert.equal(catalogWrites, 1);

  revision = 6;
  deleted = false;
  await pull();
  assert.deepEqual(JSON.parse(await readFile(bundledFile, "utf8")), restoredBody);
  assert.deepEqual(catalog.maps.fantasy, { "test-map": 6 });
  assert.deepEqual(catalog.retiredMaps?.fantasy, {});
} finally {
  await rm(bundledFile, { force: true });
  await rmdir(worldDir);
  await rmdir(mapRoot);
  await rmdir(join(root, "src"));
  await rmdir(root);
}
