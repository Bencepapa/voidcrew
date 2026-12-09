import assert from "node:assert/strict";
import { missingOverrideReferences, overrideReferences, type BuiltinOverrideContent } from "./builtinOverrideRefs";
import { parseTwee } from "./dialogue";
import type { PropType } from "./props";
import type { ShopDef } from "./shop";

const texture = "fantasy_shared_0b8c1f6e-1111-4222-8333-444455556666";
const portrait = "fantasy_portrait_0b8c1f6e-1111-4222-8333-444455556666";
const item = "scifi_item_0b8c1f6e-1111-4222-8333-444455556666";
const sound = "fantasy_sound_0b8c1f6e-1111-4222-8333-444455556666";

const sprite = "fantasy_shared_12345678-1234-1234-1234-123456789abc";
const pickup = "fantasy_item_12345678-1234-1234-1234-123456789abc";
const prop: { id: string; type: PropType } = { id: "sign", type: {
  kind: "billboard", texture, size: [1, 1, 1], attachments: [
    { id: "fruit", sprite, item, pickup, anchor: { u: .5, v: .5 } },
  ],
} };
const dialogue = parseTwee(":: Start [start]\n@shop merchant\n", "guide").dialogue;
const shop: ShopDef = {
  id: "merchant", name: "Merchant", portrait,
  stock: [{ item, qty: 1 }, { item: "medkit", qty: 1 }], buyRate: 1, sellRate: 1,
};
const content: BuiltinOverrideContent = {
  props: [prop],
  dialogues: [{ id: "guide", dialogue }],
  shops: [shop],
  stories: [{ id: "campaign", twee: ":: Start\n@give " + item + "\n@shop merchant\n" }],
  tunings: [{ id: "floor1", tuning: { footstepSound: sound } }],
};

const refs = overrideReferences(content);
const has = (kind: string, id: string) => refs.some(ref => ref.kind === kind && ref.id === id);
assert.ok(has("texture", texture));
assert.ok(has("shop", "merchant"));
assert.ok(has("portrait", portrait));
assert.ok(has("item", item));
assert.ok(has("item", "medkit"));
assert.ok(has("sound", sound));
assert.ok(refs.some(ref => ref.kind === "shop" && ref.from === "dialogue:guide"));
assert.ok(refs.some(ref => ref.kind === "texture" && ref.from === "prop:sign"));
assert.ok(refs.some(ref => ref.kind === "item" && ref.from === "story:campaign"));
for (const [kind, id] of [["texture", sprite], ["item", item], ["item", pickup]]) {
  assert.ok(refs.some(ref => ref.kind === kind && ref.id === id && ref.from === "prop:sign"));
}

const missing = missingOverrideReferences(content, ref => ref.kind === "shop" || ref.id === texture);
assert.deepEqual(missing.map(ref => [ref.kind, ref.id]), [
  ["texture", sprite],
  ["item", item],
  ["item", pickup],
  ["portrait", portrait],
  ["sound", sound],
]);
assert.ok(!missing.some(ref => ref.id === "medkit"));
assert.deepEqual(missingOverrideReferences(content, () => true), []);

const actorContent: BuiltinOverrideContent = { actors: [{ id: "goblin", type: {
  attachments: [{ id: "weapon", socket: "handR", sprite, item, pickup }],
} }] };
assert.deepEqual(missingOverrideReferences(actorContent, ref => ref.id === item), [
  { kind: "texture", id: sprite, from: "actor:goblin" },
  { kind: "item", id: pickup, from: "actor:goblin" },
]);
