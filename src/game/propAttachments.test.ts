import assert from "node:assert/strict";
import { attachmentChance, attachmentLocal, readPropAttachments, type PropAttachment } from "./propAttachments";
import type { AttachmentContext } from "./mapEnvironment";

const berry: PropAttachment = { id: "Berry_1-a", anchor: { u: 0.5, v: 0.5 }, pickup: "berry" };
assert.equal(readPropAttachments(null), undefined);
assert.deepEqual(readPropAttachments([]), []);
assert.deepEqual(
  readPropAttachments([null, { ...berry, id: "bad:id" }, { ...berry, anchor: { u: NaN, v: 0 } }, { ...berry, pickup: 4 }, berry, berry]),
  [berry],
);
assert.deepEqual(
  readPropAttachments([{
    ...berry, anchor: { u: -1, v: 2 }, scale: 9, offsetZ: -1, count: 0, flipX: true,
    chance: { base: 4, mods: [{ when: "day", mul: -1 }, { when: "flag:ripe", mul: 99 }] },
    respawn: { min: 5, max: -2 },
  }]),
  [{
    ...berry, anchor: { u: 0, v: 1 }, scale: 4, offsetZ: 0, count: 1, flipX: true,
    chance: { base: 1, mods: [{ when: "day", mul: 0 }, { when: "flag:ripe", mul: 20 }] },
    respawn: { min: 0, max: 5 },
  }],
);
assert.deepEqual(readPropAttachments([
  { ...berry, chance: { base: 1, mods: [{ when: "summer", mul: 2 }] } },
  { ...berry, chance: { base: 1, mods: [{ when: "flag:", mul: 2 }] } },
  { ...berry, respawn: { min: 1, max: Infinity } },
  { ...berry, scale: -1, offsetZ: 1, chance: { base: -1 } },
]), [{ ...berry, scale: 0.05, offsetZ: 0.2, chance: { base: 0 } }]);
assert.equal(readPropAttachments([null, ...Array.from({ length: 14 }, (_, i) => ({ ...berry, id: String(i) }))])?.at(-1)?.id, "11");

const ctx: AttachmentContext = { time: "dusk", rain: true, snow: false, flags: new Set(["ripe"]) };
const conditional: PropAttachment = {
  ...berry,
  chance: { base: 0.25, mods: [
    { when: "dusk", mul: 2 }, { when: "rain", mul: 2 }, { when: "flag:ripe", mul: 0.5 },
    { when: "night", mul: 0 }, { when: "snow", mul: 0 }, { when: "flag:dry", mul: 0 },
  ] },
};
assert.equal(attachmentChance(conditional, ctx), 0.5);
assert.equal(attachmentChance(conditional, ctx, 4), 1);
assert.equal(attachmentChance(conditional, ctx, -1), 0);
assert.equal(attachmentChance(conditional, { ...ctx, snow: true }), 0);
assert.equal(attachmentChance(berry, ctx), 1);
assert.equal(attachmentChance(berry, ctx, 0.5), 0.5);

for (const [u, v, x, y] of [[0, 0, -2, -3], [0, 1, -2, 3], [1, 0, 2, -3], [1, 1, 2, 3]]) {
  assert.deepEqual(attachmentLocal({ ...berry, anchor: { u, v } }, 4, 6, { w: 0.25, h: 0.5 }),
    { x, y, z: 0.01, w: 0.25, h: 0.5 });
}
assert.deepEqual(attachmentLocal({ ...berry, scale: 2, offsetZ: 0, flipX: true }, 4, 6, { w: 0.25, h: 0.5 }),
  { x: 0, y: 0, z: 0, w: 0.5, h: 1 });
