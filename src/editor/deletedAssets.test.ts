import assert from "node:assert/strict";
import type { GameMap } from "../game/types";
import type { AssetKind } from "./assetDeletionLogic";
import { deletedAssets } from "./deletedAssets";
import { rememberAssetRetirements, retiredKinds } from "./assetRetirements";

const uuid = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const npc = `fantasy_actor_${uuid(1)}`, wall = `fantasy_shared_${uuid(2)}`, key = `fantasy_item_${uuid(3)}`, sky = `fantasy_sky_${uuid(4)}`;
rememberAssetRetirements([`fantasy--actor--${npc}.json`, `fantasy--texture--${wall}.json`, `fantasy--item--${key}.json`,
  `fantasy--sky--${sky}.json`, "common--dialogue--smith.json", "not a mark"]);
assert.deepEqual(retiredKinds(npc), ["actor"]);
assert.deepEqual(retiredKinds("smith"), ["dialogue"]);
assert.deepEqual(retiredKinds("not a mark"), []);

const map = {
  width: 3, height: 1, cells: [["floor", "floor", "wall"]], structureKey: JSON.stringify({ npc }), name: "smith",
  actors: [
    { actor: npc, cell: { x: 0, y: 0 } }, { actor: npc, cell: { x: 1, y: 0 } },
    { actor: "robot1", cell: { x: 1, y: 0 }, dialogue: { library: "smith", entry: "smith" } },
  ],
  doors: [{ cell: { x: 1, y: 0 }, lock: { key: `key.${key}` } }],
  textures: { sky },
  wallTextureAt: (x: number) => x < 2 ? wall : undefined,
} as unknown as GameMap;

const by = (kind: AssetKind) => deletedAssets(map, retiredKinds).filter(asset => asset.kind === kind);
assert.deepEqual(by("actor").map(asset => asset.cell), [{ x: 0, y: 0 }, { x: 1, y: 0 }], "each placement is its own row");
assert.deepEqual(by("texture"), [{ kind: "texture", id: wall, cell: { x: 0, y: 0 }, count: 2 }], "a texture is one row");
assert.deepEqual(by("item"), [{ kind: "item", id: key, cell: { x: 1, y: 0 }, count: 1 }], "a key inside a lock counts");
assert.deepEqual(by("sky"), [{ kind: "sky", id: sky, count: 1 }]);
assert.deepEqual(by("dialogue"), [{ kind: "dialogue", id: "smith", cell: { x: 1, y: 0 }, count: 1 }], "a plain name only where a dialogue is named");
assert.deepEqual(deletedAssets(map, () => []), []);
console.log("deletedAssets ok");
