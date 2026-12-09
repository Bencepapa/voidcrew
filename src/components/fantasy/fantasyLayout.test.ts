// Run: npx tsx src/components/fantasy/fantasyLayout.test.ts
import assert from "node:assert/strict";
import { fantasyLayout, toPx } from "./fantasyLayout";

const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} != ${b}`);

// 16:9 is the mockup's stage
{
  const l = fantasyLayout({ winW: 1920, winH: 1080, arrows: false });
  assert.equal(l.scale, 1);
  assert.deepEqual(l.view, { x: 400, y: 0, w: 920, h: 856 });
  assert.deepEqual(l.log, { x: 1320, y: 700, w: 600, h: 380 });
  assert.deepEqual(l.context, { x: 400, y: 856, w: 920, h: 224 });
  assert.equal(l.arrowPad, null);
}

// with arrows the log goes under the view and the pad bottom right
{
  const l = fantasyLayout({ winW: 1920, winH: 1080, arrows: true });
  assert.deepEqual(l.log, { x: 400, y: 856, w: 920, h: 224 });
  assert.deepEqual(l.arrowPad, { x: 1320, y: 704, w: 600, h: 376 });
  assert.equal(l.context, null);
}

// extra width goes to the view
{
  const l = fantasyLayout({ winW: 2560, winH: 1080, arrows: false });
  assert.equal(l.view.w, 1560);
  assert.equal(l.cards.x, 1960);
}

// a taller window scales by width; the extra height goes to the view and the book
{
  const l = fantasyLayout({ winW: 1024, winH: 768, arrows: false });
  near(l.scale, 1024 / 1728, "scale");
  near(l.stageW, 1728, "stageW");
  near(l.stageH, 1296, "stageH");
  near(l.view.h, 1072, "view h");
  near(l.view.w, 728, "view w");
  near(l.book.y + l.book.h + 136, l.stageH, "book bottom");
}

// fills the window exactly
for (const [winW, winH] of [[844, 390], [1280, 800], [3840, 1080]]) {
  const l = fantasyLayout({ winW, winH, arrows: true });
  near(l.stageW * l.scale, winW, "width");
  near(l.stageH * l.scale, winH, "height");
  near(l.left.w + l.view.w + l.cards.w, l.stageW, "columns");
}

assert.deepEqual(toPx({ x: 400, y: 0, w: 920, h: 856 }, 0.5), { x: 200, y: 0, w: 460, h: 428 });

// compact: a full-width view; the picture shifts toward the uncovered part; the context floats bottom right
{
  const closed = fantasyLayout({ winW: 1920, winH: 1080, arrows: false, panels: "compact", open: { left: false, right: false, side: "right" } });
  assert.deepEqual(closed.view, { x: 0, y: 0, w: 1920, h: 856 });
  assert.equal(closed.shift, 0);
  assert.deepEqual(closed.context, { x: 1428, y: 874, w: 492, h: 206 });
  assert.deepEqual(closed.log, { x: 0, y: 856, w: 1428, h: 224 });
  assert.equal(closed.miniCrew?.length, 4);
  const crew = fantasyLayout({ winW: 1920, winH: 1080, arrows: true, panels: "compact", open: { left: false, right: true, side: "right" } });
  assert.equal(crew.shift, -300);
  assert.deepEqual(crew.arrowPad, { x: 1320, y: 704, w: 600, h: 376 });
  assert.equal(crew.miniCrew, null);
  assert.deepEqual(crew.log, { x: 0, y: 856, w: 1320, h: 224 });
  const book = fantasyLayout({ winW: 1920, winH: 1080, arrows: true, panels: "compact", open: { left: true, right: false, side: "left" } });
  assert.equal(book.shift, 200);
  assert.deepEqual(book.arrowPad, { x: 1428, y: 754, w: 492, h: 326 });
}

// dock: the view is narrower by the docked panel, on the other side of it
{
  const l = fantasyLayout({ winW: 1920, winH: 1080, arrows: false, panels: "dock", open: { left: true, right: false, side: "left" } });
  assert.deepEqual(l.view, { x: 400, y: 0, w: 1320, h: 856 });
  assert.equal(l.shift, 0);
  assert.deepEqual(l.miniCrew?.[1], { x: 1756, y: 192 });
}

console.log("fantasyLayout: ok");