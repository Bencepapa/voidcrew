// Run: npx tsx src/editor/imageDraftLogic.test.ts
import assert from "node:assert/strict";
import type { SharedImage } from "../render/sharedImages";
import { canReviseImage, draftFromPublished, imageChannelFlags, imageChannelUrls, publishedUuid, readImageChannels } from "./imageDraftLogic";

const uuid = "0b8c1f6e-1111-4222-8333-444455556666";
const pickup: SharedImage = {
  id: `fantasy_item_${uuid}`, world: "fantasy", type: "item", name: "Red apple", width: 16, height: 16, url: "https://x/r2/diffuse.png",
  pickup: { category: "supplies", height: 0.2, glow: 0.5, value: 7, depthUrl: "https://x/r2/depth.png", normalUrl: "https://x/r2/normal.png" },
};
const decal: SharedImage = { id: `scifi_decal_${uuid}`, world: "scifi", type: "decal", name: "Stain", width: 32, height: 32, surface: "floor", url: "https://x/r1/diffuse.png" };
const still: SharedImage = { id: `fantasy_portrait_${uuid}`, world: "fantasy", type: "portrait", name: "Elder", width: 256, height: 256, purpose: "loading", url: "https://x/r1/diffuse.png" };

// the uuid is the id without "<world>_<type>_"; a built-in picture (any other id) has none
assert.equal(publishedUuid(pickup), uuid);
assert.equal(publishedUuid(decal), uuid);
assert.equal(publishedUuid({ id: "puddle", world: "fantasy", type: "decal" }), "");
assert.equal(publishedUuid({ id: `scifi_item_${uuid}`, world: "fantasy", type: "item" }), "", "the world must match");
assert.equal(publishedUuid({ id: `fantasy_item_${uuid}x`, world: "fantasy", type: "item" }), "", "a malformed uuid");

// Old metadata leaves both optional channels absent.
assert.deepEqual(imageChannelUrls({}, "https://x/r1/"), {});
assert.deepEqual(imageChannelUrls({ hasNormal: "true", hasDepth: false }, "https://x/r1/"), {});
assert.deepEqual(imageChannelUrls({ hasNormal: true, hasDepth: true }, "https://x/r3/"), {
  normalUrl: "https://x/r3/normal.png", depthUrl: "https://x/r3/depth.png",
});

// pickups and decals can be revised, stills (flat pictures) and built-ins cannot
assert.equal(canReviseImage(pickup), true);
assert.equal(canReviseImage(decal), true);
assert.equal(canReviseImage(still), true);
assert.equal(canReviseImage({ id: "puddle", world: "fantasy", type: "decal" }), false);
// a published sky can be revised too (a new upload, or the seam fixed); its draft keeps id, uuid and name, and has no maps
{
  const sky: SharedImage = { id: `fantasy_sky_${uuid}`, world: "fantasy", type: "sky", name: "Storm", width: 2048, height: 1024, url: "https://x/r1/diffuse.png" };
  assert.equal(publishedUuid(sky), uuid);
  assert.equal(canReviseImage(sky), true);
  const draft = draftFromPublished(sky, { png: new Blob(["s"]) });
  assert.equal(draft.type, "sky");
  assert.equal(draft.id, sky.id);
  assert.equal(draft.name, "Storm");
  assert.equal(draft.pickup, undefined);
  assert.equal(draft.channelMaps?.normal, undefined);
}

// a pickup's draft: same id and uuid (so Publish makes the next revision), appearance without URLs, the maps as uploads
{
  const png = new Blob(["d"]), normal = new Blob(["n"]), depth = new Blob(["h"]);
  const draft = draftFromPublished(pickup, { png, normal, depth });
  assert.equal(draft.id, pickup.id);
  assert.equal(draft.uuid, uuid);
  assert.equal(draft.type, "item");
  assert.equal(draft.name, "Red apple");
  assert.equal(draft.png, png);
  assert.deepEqual(draft.pickup, { category: "supplies", height: 0.2, glow: 0.5, value: 7 });
  assert.equal(draft.channelMaps?.normal, normal);
  assert.equal(draft.channelMaps?.depth, depth);
  assert.equal(draft.channelMaps?.aiDepth, false);
  assert.equal(draft.transparency.source, "alpha", "the published diffuse is already cut out: the alpha channel stays");
}

// a pickup with no own value keeps following its category (no value key)
{
  const noValue: SharedImage = { ...pickup, pickup: { ...pickup.pickup!, value: undefined } };
  const draft = draftFromPublished(noValue, { png: new Blob(["d"]) });
  assert.equal("value" in draft.pickup!, false);
}

// a decal's draft keeps its surface and has no pickup data
{
  const draft = draftFromPublished(decal, { png: new Blob(["d"]) });
  assert.equal(draft.surface, "floor");
  assert.equal(draft.pickup, undefined);
  assert.equal(draft.channelMaps, undefined);
  assert.equal(draft.world, "scifi");
}

// Decal files survive both a published revision and draft normalization.
{
  const png = new Blob(["d"]), normal = new Blob(["n"]), depth = new Blob(["h"]);
  const image = { ...decal, ...imageChannelUrls({ hasNormal: true, hasDepth: true }, "https://x/r3/") };
  const draft = draftFromPublished(image, { png, normal, depth });
  assert.deepEqual(readImageChannels(structuredClone(draft)), { normal, depth, aiDepth: false });
  const flags = imageChannelFlags({ depth, aiDepth: true });
  assert.deepEqual(flags, { hasNormal: true, hasDepth: true, normalAuto: true, depthAuto: false, aiDepth: true });
  assert.deepEqual(draftFromPublished({ ...image, ...flags }, { png, depth, normal }).channelMaps, { depth, normal: undefined, aiDepth: true });
  assert.deepEqual(readImageChannels({ decalNormal: normal }), { normal, depth: undefined, aiDepth: false });
  assert.deepEqual(readImageChannels({ pickupMaps: { normal, depth, aiDepth: true } }), { normal, depth, aiDepth: true });
}
console.log("imageDraftLogic: ok");
