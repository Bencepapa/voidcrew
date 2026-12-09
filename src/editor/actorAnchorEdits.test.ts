import assert from "node:assert/strict";
import { resolveSocket } from "../game/actorAttachments";
import { actorView, sheetLayout } from "../game/actorSheets";
import { copyAnchorAcrossRow, fillSocketColumns, frameAnchor, writeFrameAnchor } from "./actorAnchorEdits";

const layout = { ...sheetLayout(5, ["idle", "attack", "die"]), cellAspect: 1.5 };
const alignment = {
  cell: [150, 100] as const,
  offsets: Array.from({ length: 15 }, (_, i) => i === 6 ? [15, 20] as const : [0, 0] as const),
};
const anchor = { u: .5, v: .5, angle: 30, layer: "front" } as const;
const initial = writeFrameAnchor({ id: "handR", cols: [] }, layout, { row: 0, col: 0 }, anchor);
const filled = fillSocketColumns(initial, layout);
assert.equal(initial.cols.filter(Boolean).length, 1);
assert.equal(filled.cols.filter(Boolean).length, 5);
for (let sector = 0; sector < 8; sector++) {
  const { col, mirror } = actorView(layout, sector * Math.PI / 4);
  const point = resolveSocket(filled, layout, alignment, col, 0, mirror);
  assert.equal(point.visible, true);
  assert.equal(point.angle, mirror ? -30 : 30);
}

const explicit = { ...anchor, u: .25, layer: "behind" } as const;
const oneOverride = writeFrameAnchor(filled, layout, { row: 1, col: 0 }, explicit);
assert.deepEqual(oneOverride.frames, { "1:0": explicit });
assert.deepEqual(frameAnchor(oneOverride, layout, alignment, { row: 1, col: 1 }), { ...anchor, u: .4, v: .7 });
const across = copyAnchorAcrossRow(oneOverride, layout, alignment, { row: 1, col: 0 }, explicit);
assert.deepEqual(across.cols, filled.cols);
assert.equal(Object.keys(across.frames ?? {}).length, 5);
assert.deepEqual(across.frames?.["1:1"], { ...explicit, u: .15, v: .7 });
assert.equal(frameAnchor(across, layout, alignment, { row: 2, col: 0 }), undefined);
const cleared = writeFrameAnchor(across, layout, { row: 1, col: 0 });
assert.deepEqual(frameAnchor(cleared, layout, alignment, { row: 1, col: 0 }), anchor);

const fullTurn = { ...sheetLayout(8, ["idle"]), cellAspect: 1 };
const oneSide = writeFrameAnchor({ id: "handR", cols: [] }, fullTurn, { row: 0, col: 2 }, explicit);
const opposite = fillSocketColumns(oneSide, fullTurn);
assert.deepEqual(opposite.cols[6], { ...explicit, u: .75, angle: -30 });
