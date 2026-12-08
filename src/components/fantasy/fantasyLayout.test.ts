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

console.log("fantasyLayout: ok");
