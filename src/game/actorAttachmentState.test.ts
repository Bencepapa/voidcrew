import assert from "node:assert/strict";
import { actorAttachmentKey, deathDrop, deathDrops, rollActorAttachments } from "./actorAttachmentState";
import type { ActorAttachment } from "./actorAttachments";
import { clearLevelKeys } from "./levelRestart";
import { attachmentContext } from "./mapEnvironment";
import { roll } from "./roll";

const day = attachmentContext({}, new Set());
const night = { ...day, time: "night" } as const;
const known = (item: string) => item === "key" || item === "sword";

const sword: ActorAttachment = { id: "sword", item: "sword", socket: "handR", onDeath: "drop" };
const hat: ActorAttachment = { id: "hat", sprite: "hat_sprite", socket: "head", onDeath: "vanish", pickup: null };
const key: ActorAttachment = { id: "key", sprite: "key_sprite", socket: "belt", pickup: "key", count: 2, chance: { base: 0.5 } };
const lamp: ActorAttachment = {
  id: "lamp", item: "sword", socket: "handL", chance: { base: 1, mods: [{ when: "night", mul: 0 }] },
};
const atts = [sword, hat, key, lamp];
const actor = "7|deck|actor 3";

assert.equal(actorAttachmentKey(actor, "key"), "7|deck|actor 3|att key");

// no attachments: nothing rolled
const none = new Map<string, boolean>();
assert.equal(rollActorAttachments(undefined, actor, day, none).size, 0);
assert.equal(none.size, 0);

// always-present ones are there; chance follows roll(key#0); the same seed gives the same presence
const rolled = new Map<string, boolean>();
const present = rollActorAttachments(atts, actor, day, rolled);
assert.ok(present.has("sword") && present.has("hat") && present.has("lamp"));
assert.equal(present.has("key"), roll(`${actorAttachmentKey(actor, "key")}#0`) < 0.5);
assert.deepEqual([...rollActorAttachments(atts, actor, day, new Map())], [...present]);
assert.equal(rolled.size, 4);

// once rolled, a changed context does not change it; a fresh roll at night drops the lamp
assert.ok(rollActorAttachments(atts, actor, night, rolled).has("lamp"));
assert.ok(!rollActorAttachments(atts, actor, night, new Map()).has("lamp"));

// another actor rolls on its own key; over many actors the 0.5 key is there about half the time
let keys = 0;
for (let i = 0; i < 400; i++) if (rollActorAttachments([key], `7|deck|spawn ${1000 + i}`, day, new Map()).has("key")) keys++;
assert.ok(keys > 150 && keys < 250, `key present ${keys}/400`);

// switched off on the map: neither present nor rolled
const offRolled = new Map<string, boolean>();
const off = rollActorAttachments(atts, actor, day, offRolled, ["sword", "lamp"]);
assert.ok(!off.has("sword") && !off.has("lamp") && off.has("hat"));
assert.ok(!offRolled.has(actorAttachmentKey(actor, "sword")));

// a level restart clears the rolls of that level only
const levelKeys = clearLevelKeys(new Set([...rolled.keys(), "8|other|actor 0|att sword"]), "7|deck");
assert.deepEqual([...levelKeys], ["8|other|actor 0|att sword"]);

// on death: "drop" (the default) leaves the pickup, or the item it is drawn from; ornaments and "vanish" leave nothing
assert.deepEqual(deathDrop(sword, known), { item: "sword", count: 1 });
assert.deepEqual(deathDrop(key, known), { item: "key", count: 2 });
assert.equal(deathDrop(hat, known), null);
assert.equal(deathDrop({ ...sword, onDeath: "vanish" }, known), null);
assert.equal(deathDrop({ ...sword, pickup: null }, known), null);
assert.equal(deathDrop({ ...sword, item: "unknown" }, known), null);
assert.equal(deathDrop({ id: "x", sprite: "s", socket: "head" }, known), null);
assert.deepEqual(deathDrops(atts, new Set(["sword", "hat", "key"]), known), [
  { item: "sword", count: 1 }, { item: "key", count: 2 },
]);
assert.deepEqual(deathDrops(atts, new Set(), known), []);
assert.deepEqual(deathDrops(undefined, new Set(["sword"]), known), []);
