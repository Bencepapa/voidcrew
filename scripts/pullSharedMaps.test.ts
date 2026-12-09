import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pullSharedMaps } from "./pullSharedMaps";

const root = await mkdtemp(join(tmpdir(), "voidcrew-pull-maps-"));
const mapRoot = join(root, "src", "maps");
const worldDir = join(mapRoot, "fantasy");
const bundledFile = join(worldDir, "test-map.json");
const catalog: Parameters<typeof pullSharedMaps>[2] = { maps: { fantasy: { "test-map": 4 } } };
const restoredBody = { layout: ["###"], name: "Restored map" };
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
      return !migrationsApplied ? Response.json({ code: "PGRST205" }, { status: 404 })
        : Response.json(deleted ? [{ id: "test-map", revision }] : []);
    case "/rest/v1/void_maps":
      assert.equal(url.searchParams.get("revision"), "eq.6");
      return Response.json([{ body: restoredBody }]);
    default: throw new Error(`Unexpected request ${path}`);
  }
};
const pull = (dryRun = false) => pullSharedMaps(root, "fantasy", catalog, {
  request, dryRun, release: false, saveCatalog: async () => { catalogWrites++; },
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
  assert.equal(existsSync(bundledFile), true);
  await pull();
  assert.equal(existsSync(bundledFile), false);
  assert.deepEqual(catalog.maps.fantasy, {});
  assert.deepEqual(catalog.retiredMaps, { fantasy: { "test-map": 5 } });
  await pull();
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
