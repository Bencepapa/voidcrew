import assert from "node:assert/strict";
import type { ActorSocket } from "../../game/actorAttachments";
import { actorEffectPresenceId, actorPresenceRows, rollActorAttachments } from "../../game/actorAttachmentState";
import {
  EFFECT_LIGHT_INTENSITY, effectLight, effectLightLevel, effectLocalPoint, effectsLit, effectWorldPoint,
} from "./actorEffectPlacement";
import { FIRE_LIGHT_INTENSITY } from "./lighting";

const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} != ${b}`);

const layout = { cols: 5, idleRow: 0, dieRows: [3], wreckRow: 4, cellAspect: 1 };
const socket: ActorSocket = {
  id: "handR",
  cols: [{ u: 0.75, v: 0.25 }, { u: 0.6, v: 0.5, layer: "behind" }, { u: 0.5, v: 0.5, layer: "hidden" }, null, null],
};
const parent = { w: 2, h: 4 };
const frame = (col: number, row = 0, mirror = false, onCeiling = false) => ({ col, row, mirror, onCeiling });

// the socket's point on the quad, centered, in world units
{
  const p = effectLocalPoint({}, socket, layout, undefined, frame(0), parent)!;
  close(p.x, 0.5, "x"); close(p.y, -1, "y");
  assert.ok(p.z > 0, "in front of the body");
}
// the effect's own offset moves it, mirrored with the frame and flipped on the ceiling
{
  const p = effectLocalPoint({ offset: { u: 0.1, v: 0.2 } }, socket, layout, undefined, frame(0), parent)!;
  close(p.x, 0.7, "offset x"); close(p.y, -0.2, "offset y");
  const m = effectLocalPoint({ offset: { u: 0.1, v: 0 } }, socket, layout, undefined, frame(0, 0, true), parent)!;
  close(m.x, -0.7, "mirrored: the other side, the offset with it");
  const c = effectLocalPoint({ offset: { u: 0, v: 0.2 } }, socket, layout, undefined, frame(0, 0, false, true), parent)!;
  close(c.y, 1 - 0.8, "upside down: the point and the offset flip");
}
// a socket anchored behind the body puts the effect behind it, unless the effect says otherwise
assert.ok(effectLocalPoint({}, socket, layout, undefined, frame(1), parent)!.z < 0);
assert.ok(effectLocalPoint({ layer: "front" }, socket, layout, undefined, frame(1), parent)!.z > 0);
assert.ok(effectLocalPoint({ layer: "behind" }, socket, layout, undefined, frame(0), parent)!.z < 0);
// not shown: a hidden anchor, a dying or wreck row, no such socket
assert.equal(effectLocalPoint({}, socket, layout, undefined, frame(2), parent), null);
assert.equal(effectLocalPoint({}, socket, layout, undefined, frame(0, 3), parent), null);
assert.equal(effectLocalPoint({}, socket, layout, undefined, frame(0, 4), parent), null);
assert.equal(effectLocalPoint({}, undefined, layout, undefined, frame(0), parent), null);

// into the world as three.js turns the quad (rotation.y = yaw)
{
  const at = { x: 3, y: 1, z: 5 };
  const p0 = effectWorldPoint(at, 0, { x: 0.5, y: 0.2, z: 0.1 });
  close(p0.x, 3.5, "yaw 0 x"); close(p0.y, 1.2, "y"); close(p0.z, 5.1, "yaw 0 z");
  const p90 = effectWorldPoint(at, Math.PI / 2, { x: 0.5, y: 0, z: 0 });
  // (its local +x turned a quarter: toward -z)
  close(p90.x, 3, "yaw 90 x"); close(p90.z, 4.5, "yaw 90 z");
}

// lit only while alive and really there
assert.equal(effectsLit({ diedAt: null }), true);
assert.equal(effectsLit({ diedAt: 10 }), false, "dead (or dying)");
assert.equal(effectsLit({ diedAt: null, ghost: true }), false, "a ghost in the editor");
assert.equal(effectsLit({ diedAt: null, inVentUntil: 500 }), false, "in a vent");
assert.equal(effectsLit({ diedAt: null, playingDead: true }), false, "playing dead");

// lights: a smoke gives none; a flame a small fire's orange glow that flickers; a light a steady one
assert.equal(effectLight({ kind: "smoke" }), null);
{
  const flame = effectLight({ kind: "flame" })!;
  assert.equal(flame.color, 0xff7a2a, "a neutral flame: the fire's orange");
  assert.ok(flame.intensity > 0 && flame.intensity < FIRE_LIGHT_INTENSITY, "less than a map fire");
  assert.equal(flame.flicker, 1);
  assert.equal(effectLight({ kind: "flame", color: "#40ff60" })!.color, 0x40ff60, "a green flame, a green light");
  assert.ok(effectLight({ kind: "flame" }, 2)!.range > flame.range, "a bigger NPC, a bigger torch");
}
{
  const lamp = effectLight({ kind: "light", color: "#3366ff", intensity: 2, range: 5 })!;
  assert.deepEqual(lamp, { color: 0x3366ff, intensity: EFFECT_LIGHT_INTENSITY * 2, range: 5, flicker: 0 });
  assert.equal(effectLightLevel(lamp, 123, 1), lamp.intensity, "steady");
  const flickering = { ...lamp, flicker: 1 };
  const levels = Array.from({ length: 50 }, (_, i) => effectLightLevel(flickering, i * 37, 2));
  assert.ok(levels.some(l => l !== lamp.intensity) && levels.every(l => l >= 0), "a flickering one varies, never below 0");
}

// effects are rolled with the attachments, under ids of their own
{
  const rows = actorPresenceRows([{ id: "torch", item: "torch" } as never], [
    { id: "torch", socket: "handR", kind: "flame" },
    { id: "pipe", socket: "head", kind: "smoke", chance: { base: 0 } },
  ]);
  assert.deepEqual(rows.map(r => r.id), ["torch", actorEffectPresenceId("torch"), actorEffectPresenceId("pipe")]);
  const ctx = { night: false, day: true, dusk: false, rain: false, snow: false, flags: new Set<string>() } as never;
  const present = rollActorAttachments(rows, "lvl|a1", ctx, new Map());
  assert.ok(present.has(actorEffectPresenceId("torch")), "no chance: always there");
  assert.ok(!present.has(actorEffectPresenceId("pipe")), "chance 0: never");
  assert.deepEqual(actorPresenceRows(undefined, undefined), []);
}
