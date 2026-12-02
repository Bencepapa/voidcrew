import assert from "node:assert/strict";
import { assetLocation, deletionOutcome, findAssetUsage, removeAssetObjects, retiredFile, type AssetKind } from "./assetDeletionLogic";

const uuid = "0b8c1f6e-1111-4222-8333-444455556666";
for (const kind of ["decal", "item", "portrait", "sky", "prop", "door", "actor", "sound"] satisfies AssetKind[]) {
  const target = { world: "fantasy", kind, id: `fantasy_${kind}_${uuid}` } as const;
  assert.deepEqual(assetLocation(target), { path: `fantasy/${kind}/${uuid}` });
  assert.equal(retiredFile(target), `fantasy--${kind}--${target.id}.json`);
}
assert.deepEqual(assetLocation({ world: "scifi", kind: "texture", id: `scifi_shared_${uuid}-stone` }), { path: `scifi/${uuid}-stone.png`, flat: true });
assert.deepEqual(assetLocation({ world: "scifi", kind: "texture", id: `scifi_shared_${uuid}` }), { path: `scifi/${uuid}` });
assert.deepEqual(assetLocation({ world: "scifi", kind: "story", id: "my-story" }), { path: "scifi/story/my-story" });
assert.deepEqual(assetLocation({ kind: "dialogue", id: "my-library" }), { path: "common/dialogue/my-library" });
assert.deepEqual(assetLocation({ kind: "shop", id: "my-shop" }), { path: "common/shop/my-shop" });
assert.equal(assetLocation({ world: "scifi", kind: "texture", id: "wall4" }), undefined);
assert.equal(assetLocation({ kind: "shop", id: "../map" }), undefined);

const paths = ["fantasy/test/r1/meta.json", "fantasy/test/r2/meta.json"];
assert.equal(deletionOutcome([], []), "missing");
assert.equal(deletionOutcome(paths, []), "refused");
assert.equal(deletionOutcome(paths, [{ name: paths[0] }, { name: paths[0] }]), "partial");
assert.equal(deletionOutcome(paths, [{ name: "unrelated" }, { name: paths[1] }]), "partial");
assert.equal(deletionOutcome(paths, paths.map(name => ({ name }))), "deleted");

assert.deepEqual(findAssetUsage("my-shop", [
  { group: "publishedMap", label: "A", content: { events: [{ shop: "my-shop" }] } },
  { group: "localMap", label: "B", content: { events: [{ shop: "my-shop-other" }] } },
  { group: "localMap", label: "B", content: { actors: [{ shop: "my-shop" }] } },
  { group: "localMap", label: "B", content: { actors: [{ shop: "my-shop" }] } },
  { group: "asset", label: "Self", owner: "my-shop", content: { id: "my-shop" } },
  { group: "asset", label: "Dialogue", content: ":: Shop\n@shop my-shop\n" },
]), [
  { group: "publishedMap", label: "A" },
  { group: "localMap", label: "B" },
  { group: "asset", label: "Dialogue" },
]);

async function testStorageDeletion() {
  const asset = { path: `fantasy/decal/${uuid}` };
  const removals: string[][] = [];
  const files = new Map([
    [asset.path, [{ name: "r1", id: null }, { name: "r2", id: null }]],
    [asset.path + "/r1", [{ name: "meta.json", id: "m1" }]],
    [asset.path + "/r2", [{ name: "meta.json", id: "m2" }, { name: "depth.png", id: "depth" }]],
  ]);
  const list = async (path: string) => files.get(path) ?? [];
  assert.equal(await removeAssetObjects(asset, {
    list,
    remove: async paths => {
      removals.push([...paths]);
      return paths.map(name => ({ name }));
    },
  }), "deleted");
  assert.deepEqual(removals, [[`${asset.path}/r1/meta.json`, `${asset.path}/r2/meta.json`, `${asset.path}/r2/depth.png`]]);
  assert.equal(await removeAssetObjects(asset, { list, remove: async () => [] }), "refused");
  assert.equal(await removeAssetObjects({ path: "missing" }, { list, remove: async () => assert.fail("Nothing to delete") }), "missing");
}

void testStorageDeletion();
