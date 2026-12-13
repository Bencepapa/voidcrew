import assert from "node:assert/strict";
import { assetKey, isDepthFile, releaseClosure, type ReleaseAsset, type ReleaseMap } from "./releaseClosure";

const map = (id: string, data: unknown = {}, world: ReleaseMap["world"] = "fantasy"): ReleaseMap =>
  ({ id, world, data, rev: id === "forest" ? 5 : null });
const texture = (id: string): ReleaseAsset => ({ kind: "texture", id });
const maps = [
  map("start", {
    lifts: [{ to: "cellar" }], exits: [{ to: { map: "forest" } }],
    actors: [{ actor: "foreign-actor" }, { actor: "innkeeper", dialogue: { library: "guide" } }],
    doors: [{ type: "portcullis" }],
    props: [{ prop: "billboard" }, { prop: "prism", texture: "relief" }, { prop: "roof" },
      { prop: "fence", texture: "fence-face", fence: { top: "fence-cap", deco: { texture: "fence-post" } } }],
    textures: { wall: "wall" },
    layers: { floorTexture: { legend: { "1": "floor", "2": "unused-slot" }, rows: ["1"] } },
  }),
  map("cellar", { mapLinks: [{ target: { mapId: "tunnel" } }], triggers: [{ effect: "visit('event-map')", do: ["play:bell"] }] }),
  map("tunnel", { stairs: [{ to: { map: "start" } }], doors: [{ to: { map: "foreign-map" } }] }),
  map("forest"), map("foreign-map", {}, "scifi"), map("event-map"),
  map("legend-map", { items: [{ item: "quest-item" }], transitions: [{ destinationMap: "story-link" }] }),
  map("story-link"), map("dialogue-map"), map("unreachable"),
  { ...map("ship-map"), links: ["dock"] }, map("dock"),
];
const assets: ReleaseAsset[] = [
  ...["flat-tree", "relief", "original", "wall", "floor", "unused", "unused-slot", "roof-tile", "gate-leaf", "gate-frame",
    "fence-face", "fence-cap", "fence-post", "fruit-sprite", "unplaced-sprite"].map(texture),
  { kind: "particle", id: "fruit-sprite" },
  { kind: "image", id: "fruit-art" }, { kind: "image", id: "fruit-reward" },
  { kind: "prop", id: "billboard", prop: {
    kind: "billboard", texture: "flat-tree", relief: 1, size: [1, 1, 1],
    attachments: [{ id: "fruit", sprite: "fruit-sprite", item: "fruit-art", pickup: "fruit-reward", anchor: { u: .5, v: .5 } }],
  }, data: { lods: ["/models/tree/model.glb"] } },
  { kind: "prop", id: "unplaced", prop: { kind: "billboard", texture: "flat-tree", size: [1, 1, 1],
    attachments: [{ id: "fruit", sprite: "unplaced-sprite", pickup: null, anchor: { u: .5, v: .5 } }],
  } },
  { kind: "prop", id: "prism", prop: { kind: "prism", texture: "original", size: [1, 1, 1] } },
  { kind: "prop", id: "roof", prop: { kind: "roof", texture: "roof-tile", profile: [{ kind: "slope", run: 1 }], size: [1, 1, 1] } },
  { kind: "prop", id: "fence", prop: { kind: "fence", form: "edge", size: [1, 1, 1] } },
  { kind: "actor", id: "foreign-actor", world: "scifi" },
  { kind: "actor", id: "innkeeper", data: { sheet: "villager", portrait: "face", sample: "hello" } },
  { kind: "actorSheet", id: "villager" }, { kind: "image", id: "face" },
  { kind: "sound", id: "hello" }, { kind: "sound", id: "bell" },
  { kind: "model", id: "tree-model", paths: ["public/models/tree/model.glb"] },
  { kind: "door", id: "portcullis", data: { leaf: "gate-leaf", frame: "gate-frame" } },
  { kind: "dialogue", id: "guide", data: '@on level_exit dialogue-map\n@shop merchant' },
  { kind: "shop", id: "merchant", data: { offers: [{ item: "quest-item" }] } },
  { kind: "item", id: "quest-item" },
];
const request = { world: "fantasy" as const, startMap: "start", maps, assets, story: ["@on level_enter legend-map\n@on level_enter ship-map"] };
const result = releaseClosure(request);
const band = releaseClosure({
  ...request,
  maps: [map("start", { horizonBand: { image: "band-sky" } })],
  assets: [{ kind: "sky", id: "band-sky" }],
});
assert.ok(band.assets.has("sky:band-sky"));
const switchSprites = releaseClosure({
  ...request,
  maps: [map("start", { props: [{ prop: "lever", operable: { switchSprite: { mode: "sprite", on: "placed-image" } } }] })],
  assets: [
    { kind: "prop", id: "lever", prop: { kind: "operable", model: "lever", size: [1, 1, 1], switchSprite: { mode: "sprite", off: "type-image" } } },
    { kind: "image", id: "placed-image" }, { kind: "image", id: "type-image" },
  ],
});
assert.ok(switchSprites.assets.has("image:placed-image"));
assert.ok(switchSprites.assets.has("image:type-image"));
const lever = releaseClosure({
  ...request,
  maps: [map("start", { props: [{ prop: "lever" }] })],
  assets: [
    { kind: "prop", id: "lever", prop: { kind: "operable", model: "lever", size: [1, 1, 1], leverSkin: { off: "brass", on: "iron" } } },
    texture("brass"), texture("iron"),
  ],
});
for (const id of ["texture:brass", "texture:iron"]) {
  assert.ok(lever.assets.has(id));
  assert.ok(!lever.depth.has(id));
}
const reasons = Object.fromEntries([...result.maps].map(([id, value]) => [id, value.why]));
assert.deepEqual(reasons, {
  start: "start", cellar: "link", forest: "link", tunnel: "link", "event-map": "story",
  "legend-map": "story", "story-link": "link", "dialogue-map": "story",
  "ship-map": "story", dock: "link",
});
assert.equal(result.maps.get("forest")?.rev, 5);
const has = (kind: string, id: string) => result.assets.has(assetKey({ kind, id }));
assert.ok(has("item", "quest-item"));
assert.ok(has("shop", "merchant"));
assert.ok(!has("actor", "foreign-actor"));
assert.ok(!has("texture", "unused"));
assert.ok(!has("texture", "unused-slot"));
assert.ok(!has("texture", "original"));
assert.ok(has("texture", "flat-tree"));
assert.ok(!result.depth.has("texture:flat-tree"));
assert.ok(has("texture", "fruit-sprite"));
assert.ok(!result.depth.has("texture:fruit-sprite"));
assert.ok(!has("particle", "fruit-sprite"));
assert.ok(!has("texture", "unplaced-sprite"));
for (const id of ["fruit-art", "fruit-reward"]) {
  assert.ok(has("image", id));
  assert.ok(result.depth.has("image:" + id));
}
assert.ok(result.depth.has("texture:relief"));
assert.ok(result.depth.has("texture:wall"));
assert.ok(result.depth.has("texture:floor"));
for (const id of ["gate-leaf", "gate-frame", "fence-face", "fence-cap", "fence-post"]) {
  assert.ok(result.depth.has("texture:" + id), id);
}
assert.ok(has("texture", "roof-tile"));
assert.ok(!result.depth.has("texture:roof-tile"));
assert.ok(has("actorSheet", "villager"));
assert.ok(has("model", "tree-model"));
assert.ok(has("image", "face"));
assert.ok(has("sound", "hello"));
assert.ok(has("sound", "bell"));
assert.ok(releaseClosure({ ...request, maps: [...maps, map("start", { textures: { wall: "flat-tree" }, props: [{ prop: "billboard" }] })] }).depth.has("texture:flat-tree"));
const all = releaseClosure({ ...request, keepAll: true });
assert.equal(all.maps.get("unreachable")?.why, "keep-all");
assert.equal(all.maps.get("cellar")?.why, "link");
assert.ok(all.assets.has("texture:unused"));
assert.ok(all.depth.has("texture:flat-tree"));
assert.ok(!all.maps.has("foreign-map"));
assert.ok(!all.assets.has("actor:foreign-actor"));
const published = releaseClosure({ ...request, assets: [...assets,
  { kind: "story", world: "fantasy", id: "published", data: "@on map_entered unreachable" },
  { kind: "story", world: "scifi", id: "other-world", data: "@give item" },
] });
assert.equal(published.maps.get("unreachable")?.why, "story");
assert.ok(published.assets.has("story:published"));
assert.ok(!published.assets.has("story:other-world"));
// the map's background music is a sound the package must carry
const music = releaseClosure({ ...request, maps: [map("start", { music: { sound: "theme" } })],
  assets: [...assets, { kind: "sound", id: "theme" }] });
assert.ok(music.assets.has(assetKey({ kind: "sound", id: "theme" })));

const actorArt = releaseClosure({
  ...request,
  maps: [map("start", { actors: [{ actor: "goblin" }], creatures: [{ actor: "shared-goblin" }] })],
  assets: [
    { kind: "actor", id: "goblin", refs: [{ kind: "texture", id: "override-sprite" }], data: {
      attachments: [{ id: "sword", socket: "handR", sprite: "base-sprite", item: "blade" }],
    } },
    { kind: "actor", id: "shared-goblin", data: {
      attachments: [{ id: "reward", socket: "handR", item: "blade", pickup: "gem" },
        { id: "invalid", sprite: "unused" }],
    } },
    ...["base-sprite", "override-sprite", "unused"].map(texture),
    { kind: "particle", id: "base-sprite" },
    { kind: "image", id: "blade" },
    { kind: "item", id: "gem", refs: [{ kind: "image", id: "gem", depth: true }] },
    { kind: "image", id: "gem" },
  ],
});
for (const key of ["texture:base-sprite", "texture:override-sprite", "image:blade", "item:gem", "image:gem"]) {
  assert.ok(actorArt.assets.has(key), key);
}
assert.ok(actorArt.depth.has("image:blade"));
assert.ok(actorArt.depth.has("image:gem"));
assert.ok(!actorArt.depth.has("texture:base-sprite"));
assert.ok(!actorArt.assets.has("particle:base-sprite"));
assert.ok(!actorArt.assets.has("texture:unused"));

assert.ok(isDepthFile("public/textures/tree/depth.webp"));
assert.ok(isDepthFile("public/shared-images/item.depth.png"));
assert.ok(!isDepthFile("public/textures/tree/surface.png"));
