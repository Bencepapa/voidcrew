import assert from "node:assert/strict";
import type { GameMap } from "../game/types";
import { mapAssetState, type MapAssetRef } from "./mapAssetState";

const uuid = "00000000-0000-4000-8000-000000000001";
const texture = "fantasy_shared_" + uuid;
const sound = "fantasy_sound_" + uuid;
const image = "fantasy_sky_" + uuid;
const prop = "fantasy_prop_" + uuid;
const shop = "supply-shop";
const dialogue = "welcome";

const map = {
  width: 1, height: 1,
  textures: { floor: texture, sky: image },
  music: { sound },
  props: [{ prop }],
  actors: [{ shop }, { dialogue: { library: dialogue } }],
} as unknown as GameMap;
const lookups = {
  propTextures: () => [texture],
  doorTextures: () => [],
  tuning: () => ({ footstepSound: sound }),
  extraRefs: (): MapAssetRef[] => [{ kind: "shop", id: shop }],
  isPublished: () => false,
  hasDraft: () => false,
};

const references: MapAssetRef[] = [
  { id: texture, kind: "texture" },
  { id: image, kind: "image" },
  { id: prop, kind: "prop" },
  { id: sound, kind: "sound" },
  { id: shop, kind: "shop" },
  { id: dialogue, kind: "dialogue" },
];

assert.deepEqual(mapAssetState(map, lookups),
  references.map(ref => ({ ...ref, state: "missing" })));
assert.deepEqual(mapAssetState(map, { ...lookups, hasDraft: () => true }),
  references.map(ref => ({ ...ref, state: "draft" })));
assert.deepEqual(mapAssetState(map, { ...lookups, isPublished: () => true, hasDraft: () => true }), []);
assert.deepEqual(mapAssetState(map, {
  ...lookups,
  isPublished: ({ kind }) => kind !== "sound" && kind !== "shop",
  hasDraft: ({ kind }) => kind === "sound" || kind === "texture",
}), [
  { id: sound, kind: "sound", state: "draft" },
  { id: shop, kind: "shop", state: "missing" },
]);

console.log("mapAssetState: ok");
