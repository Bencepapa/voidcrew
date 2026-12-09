import assert from "node:assert/strict";
import {
  placeOnSocket, readActorAttachments, readActorEffects, readActorSockets, readAttachmentGrip, resolveSocket,
  type ActorAttachmentOffsets, type ActorSocket,
} from "./actorAttachments";
import { defaultActorView } from "./actorSheets";
import { attachmentChance } from "./propAttachments";

const grid = { cols: 2, rows: 3 };
const point = { u: 0.25, v: 0.75, angle: 30 };
assert.equal(readActorSockets({}, grid), undefined);
assert.equal(readActorSockets([], { cols: 0, rows: 3 }), undefined);
assert.equal(readActorSockets([], { cols: 2, rows: 1.5 }), undefined);
assert.deepEqual(readActorSockets([], grid), []);
assert.deepEqual(readActorSockets([
  null,
  { id: "", cols: [] },
  { id: "ignored", cols: [], frames: [] },
  { id: "hát jel", cols: [] },
  { id: "extra", cols: [] },
  {
    id: "handR", auto: "alphaTop",
    cols: [{ u: -1, v: 2, angle: 400, layer: "front", unused: true }, { ...point, layer: "other" }, point],
    frames: {
      "0:0": { ...point, layer: "hidden" }, "2:1": point, "1:0": { ...point, v: Infinity },
      "3:0": point, "1:2": point, "01:1": point, "0:1:0": point,
    },
  },
  { id: "handR", cols: [point] },
  { id: "handL", cols: [] },
  { id: "head", cols: [] },
], grid), [
  { id: "hát jel", cols: [] },
  {
    id: "handR", cols: [{ u: 0, v: 1, angle: 360, layer: "front" }, null],
    frames: { "0:0": { ...point, layer: "hidden" }, "2:1": point },
  },
  { id: "handL", cols: [] },
  { id: "head", cols: [] },
]);
assert.deepEqual(readActorSockets([
  { id: "head", cols: Array(12).fill(point), frames: { "33:11": point } },
], { cols: 12, rows: 40 }), [{ id: "head", cols: Array(12).fill(point), frames: { "33:11": point } }]);

assert.equal(readAttachmentGrip({ u: NaN, v: 0 }), undefined);
assert.equal(readAttachmentGrip({ u: 0, v: 1, angle: "90" }), undefined);
assert.deepEqual(readAttachmentGrip({ u: 2, v: -1, angle: -500, unknown: true }), { u: 1, v: 0, angle: -360 });

const sword = { id: "sword", item: "iron-sword", socket: "handR" };
const hat = { id: "hat", sprite: "hat_sprite", socket: "head", onDeath: "vanish", pickup: null };
assert.equal(readActorAttachments(null), undefined);
assert.deepEqual(readActorAttachments([]), []);
assert.deepEqual(readActorAttachments([
  { ...sword, socket: " " },
  { ...sword, item: undefined },
  { ...sword, onDeath: "wreck" },
  { ...sword, scaleWithActor: 1 },
  { ...sword, scale: Infinity },
  { ...sword, grip: { ...point, angle: Infinity } },
  { ...sword, chance: { base: 1, mods: [{ when: "always", mul: 2 }] } },
  {
    ...sword, scale: 30, count: 0.5, offsetZ: 5, respawn: { min: 1, max: 2 }, flipX: true, scaleWithActor: false,
    grip: { u: -1, v: 2 }, chance: { base: 2, mods: [{ when: "rain", mul: 40 }, { when: "flag:dry", mul: -1 }] },
  },
  sword, hat,
]), [
  {
    ...sword, scale: 4, count: 1, flipX: true, scaleWithActor: false, onDeath: "drop",
    grip: { u: 0, v: 1 }, chance: { base: 1, mods: [{ when: "rain", mul: 20 }, { when: "flag:dry", mul: 0 }] },
  },
  hat,
]);
assert.deepEqual(readActorAttachments([sword]), [{ ...sword, onDeath: "drop" }]);
assert.equal(readActorAttachments(Array.from({ length: 8 }, (_, id) => ({ ...sword, id: String(id) })))?.at(-1)?.id, "5");
const [conditional] = readActorAttachments([{ ...sword, chance: { base: 0.2, mods: [{ when: "night", mul: 3 }] } }])!;
assert.ok(Math.abs(attachmentChance(conditional, { time: "night", rain: false, snow: false, flags: new Set() }) - 0.6) < 1e-12);

const flame = { id: "torch", socket: "handR", kind: "flame" };
assert.equal(readActorEffects(null), undefined);
assert.deepEqual(readActorEffects([
  { ...flame, kind: "spark" },
  { ...flame, color: "red" },
  { ...flame, intensity: NaN },
  { ...flame, offset: { u: 0 } },
  { ...flame, chance: { base: "1" } },
  {
    ...flame, color: "ff8800", intensity: 30, range: -2, flicker: 2, offset: { u: -2, v: 2, z: 2 },
    chance: { base: -1 }, layer: "behind", unknown: true,
  },
  flame,
  { id: "point", socket: "handL", kind: "light" },
  { id: "pipe", socket: "head", kind: "smoke" },
]), [
  { ...flame, color: "#ff8800", intensity: 3, range: 0, flicker: 1, offset: { u: -1, v: 1 }, chance: { base: 0 }, layer: "behind" },
  { id: "point", socket: "handL", kind: "light" },
  { id: "pipe", socket: "head", kind: "smoke" },
]);
assert.equal(readActorEffects(Array.from({ length: 6 }, (_, id) => ({ ...flame, id: String(id) })))?.at(-1)?.id, "3");

const layout = { cols: 8, idleRow: 0, dieRows: [2, 3], wreckRow: 4 };
const socket: ActorSocket = {
  id: "handR",
  cols: [null, point, null, null, null, null, null, null],
  frames: {
    "1:2": { u: 0.75, v: 0.25, layer: "hidden" },
    "2:1": { u: 0.75, v: 0.25, angle: 60, layer: "behind" },
  },
};
const offsets: ActorAttachmentOffsets = {
  cell: [80, 40],
  offsets: Array.from({ length: 40 }, (_, i) => i === 1 ? [10, 5] : i === 9 ? [20, 15] : [0, 0]),
};

// Exact override wins on a death row and uses the raw cell coordinates.
assert.deepEqual(resolveSocket(socket, layout, offsets, 1, 2, false, true), {
  x: 0.25, y: -0.25, z: -0.01, angle: 60, visible: true, flip: false, flipY: false,
});
assert.equal(resolveSocket(socket, layout, offsets, 2, 1).visible, false);
assert.equal(resolveSocket(socket, layout, offsets, 1, 3).visible, false);
assert.equal(resolveSocket(socket, layout, offsets, 1, 4).visible, false);

// Mesh shifts are right/down in pixels, while UVs are bottom-up.
const inherited = resolveSocket(socket, layout, offsets, 1, 1);
assert.deepEqual(inherited, { x: -0.375, y: 0.5, z: 0.01, angle: 30, visible: true, flip: false, flipY: false });
assert.deepEqual(resolveSocket(socket, layout, offsets, 1, 1, true), { ...inherited, x: 0.375, angle: -30, flip: true });
assert.deepEqual(resolveSocket(socket, layout, undefined, 1, 1, false, true), {
  ...inherited, x: -0.25, y: -0.25, angle: -30, flipY: true,
});
assert.equal(resolveSocket(socket, layout, offsets, 1, 1, false, true).y, 0);
assert.equal(resolveSocket(socket, { ...layout, cellAspect: 1 }, offsets, 1, 1).x, -0.5);

const base = resolveSocket(socket, layout, undefined, 1, 0);
const mirroredPair = { ...base, x: 0.25, angle: -30 };
assert.deepEqual(resolveSocket(socket, layout, undefined, 7, 0), mirroredPair);
assert.deepEqual(resolveSocket(socket, layout, undefined, 7, 0, true), { ...base, flip: true });
const directions = Array.from({ length: 8 }, (_, i) => defaultActorView(8, i));
directions[7] = { col: 2, mirror: false };
assert.deepEqual(resolveSocket(socket, { ...layout, directions }, undefined, 2, 0), mirroredPair);
assert.deepEqual(resolveSocket(socket, layout, undefined, 4, 0), base);
assert.equal(resolveSocket({ id: "head", cols: [null] }, layout, undefined, 1, 0).visible, false);

const parent = { w: 4, h: 2 };
const art = { w: 2, h: 4 };
const grip = { u: 0.75, v: 0.25, angle: 30 };
const atGrip = { ...base, angle: 30 };
const straight = placeOnSocket(atGrip, grip, parent, art);
assert.deepEqual(straight, { ...atGrip, x: -1.5, y: 1.5, angle: 0 });
const rotated = placeOnSocket({ ...atGrip, angle: 120 }, grip, parent, art);
assert.equal(rotated.angle, 90);
assert.ok(Math.abs(rotated.x - (-2)) < 1e-12);
assert.ok(Math.abs(rotated.y) < 1e-12);
const reflected = placeOnSocket({ ...atGrip, x: -atGrip.x, angle: -120, flip: true }, grip, parent, art);
assert.equal(reflected.angle, -90);
assert.ok(Math.abs(reflected.x + rotated.x) < 1e-12);
assert.ok(Math.abs(reflected.y - rotated.y) < 1e-12);
assert.equal(placeOnSocket({ ...atGrip, flip: true }, grip, parent, art, true).flip, false);
assert.equal(placeOnSocket({ ...atGrip, flipY: true, angle: -30 }, grip, parent, art).y, -0.5);
