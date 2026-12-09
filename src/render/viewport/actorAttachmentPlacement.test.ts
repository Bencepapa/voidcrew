import assert from "node:assert/strict";
import type { ActorSocket } from "../../game/actorAttachments";
import { actorAttachmentPlacement, type AttachmentPlacement } from "./actorAttachmentPlacement";

const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} != ${b}`);

// Where a point of the art (u, v from the bottom left) lands on the actor quad.
function artPoint(p: AttachmentPlacement, u: number, v: number) {
  const x = (u - 0.5) * p.scaleX, y = (v - 0.5) * p.scaleY;
  const cos = Math.cos(p.rotation), sin = Math.sin(p.rotation);
  return { x: p.x + x * cos - y * sin, y: p.y + x * sin + y * cos };
}

const layout = { cols: 5, idleRow: 0, dieRows: [3], wreckRow: 4, cellAspect: 1 };
const socket: ActorSocket = {
  id: "handR",
  cols: [{ u: 0.7, v: 0.4, angle: 45 }, { u: 0.6, v: 0.45, layer: "behind" }, null, null, { u: 0.5, v: 0.6, layer: "hidden" }],
  frames: { "3:0": { u: 0.5, v: 0.1, angle: 90 } },
};
const parent = { w: 1, h: 1 };
const art = { w: 0.1, h: 0.3 };
const grip = { u: 0.5, v: 0.1 };
const base = {
  att: { grip }, socket, layout, offsets: undefined, parent, art, actorScale: 1,
  frame: { col: 0, row: 0, mirror: false, onCeiling: false },
};

// The grip lands on the socket point, the art turned by the socket's angle.
const front = actorAttachmentPlacement(base);
assert.equal(front.visible, true);
close(front.z, 0.01, "front layer");
close(front.rotation, Math.PI / 4, "angle");
let hilt = artPoint(front, grip.u, grip.v);
close(hilt.x, 0.2, "hilt x");
close(hilt.y, -0.1, "hilt y");
close(front.scaleX, 0.1, "width");
close(front.scaleY, 0.3, "height");

// Mirrored view: the point and the angle mirror, the art flips.
const mirrored = actorAttachmentPlacement({ ...base, frame: { ...base.frame, mirror: true } });
hilt = artPoint(mirrored, grip.u, grip.v);
close(hilt.x, -0.2, "mirrored hilt x");
close(hilt.y, -0.1, "mirrored hilt y");
close(mirrored.rotation, -Math.PI / 4, "mirrored angle");
assert.ok(mirrored.scaleX < 0);

// On the ceiling: upside down, the grip still in the hand.
const ceiling = actorAttachmentPlacement({ ...base, frame: { ...base.frame, onCeiling: true } });
hilt = artPoint(ceiling, grip.u, grip.v);
close(hilt.x, 0.2, "ceiling hilt x");
close(hilt.y, 0.1, "ceiling hilt y");
assert.ok(ceiling.scaleY < 0);

// The actor's size scales the art (unless it opts out), the hand stays put.
const big = actorAttachmentPlacement({ ...base, parent: { w: 2, h: 2 }, actorScale: 2, att: { grip, scale: 0.5 } });
close(big.scaleX, 0.1, "scaled width");
hilt = artPoint(big, grip.u, grip.v);
close(hilt.x, 0.4, "scaled hilt x");
const fixed = actorAttachmentPlacement({ ...base, actorScale: 2, att: { grip, scaleWithActor: false } });
close(fixed.scaleY, 0.3, "unscaled height");

// The item's own grip applies when the attachment has none; its own wins.
const own = actorAttachmentPlacement({ ...base, att: {}, itemGrip: { u: 0.5, v: 0 } });
hilt = artPoint(own, 0.5, 0);
close(hilt.x, 0.2, "item grip x");
close(actorAttachmentPlacement({ ...base, itemGrip: { u: 0, v: 0 } }).x, front.x, "attachment grip wins");

// Behind the body on a back-ish view; hidden where the socket says so.
close(actorAttachmentPlacement({ ...base, frame: { ...base.frame, col: 1 } }).z, -0.01, "behind layer");
assert.equal(actorAttachmentPlacement({ ...base, frame: { ...base.frame, col: 4 } }).visible, false);

// Hidden while dying and as a wreck, unless a frame override places it.
assert.equal(actorAttachmentPlacement({ ...base, frame: { ...base.frame, col: 1, row: 3 } }).visible, false);
assert.equal(actorAttachmentPlacement({ ...base, frame: { ...base.frame, row: 4 } }).visible, false);
assert.equal(actorAttachmentPlacement({ ...base, frame: { ...base.frame, row: 3 } }).visible, true);

// No such socket on the actor: not shown.
assert.equal(actorAttachmentPlacement({ ...base, socket: undefined }).visible, false);

// The frame alignment's shift between the idle frame and this one is undone.
const offsets = { cell: [100, 100] as const, offsets: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [10, -5], [0, 0], [0, 0], [0, 0], [0, 0]] as const };
const walking = actorAttachmentPlacement({ ...base, offsets, frame: { ...base.frame, row: 1 } });
close(walking.x - front.x, -0.1, "aligned x");
close(walking.y - front.y, -0.05, "aligned y");
