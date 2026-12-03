// Run: npx tsx src/editor/areaMask.test.ts
// The area clipboard with a mask: an L shape, a ring with a hole, two islands - copied, turned, mirrored, kept and
// pasted, the mask's holes neither copied nor written over (EDITOR_UI_PLAN.md 17.1-17.3).
import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "../game/mapFormat";
import type { Vec2 } from "../game/types";

// (the game's props read Vite's import.meta.glob and import.meta.env: stand-ins take their place)
const hook = `export async function load(url, context, nextLoad) { const r = await nextLoad(url, context);
  if (r.source && !url.includes("node_modules")) r.source = String(r.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  return r; }`;
register("data:text/javascript," + encodeURIComponent(hook), import.meta.url);
const { collectArea, clipHasCell, flipClip, loadClip, orientClip, parseClip, pasteArea, rotateClip, saveClip } = await import("./areaClipboard");
const { setLayerCell } = await import("./mapEdits");

// a W x H map of open floor with walls round the edge
function room(W = 16, H = 12): MapFile {
  const layout = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1 ? "W" : ".")).join(""));
  return { name: "m", deck: 1, start: { x: 1, y: 1, facing: "E" }, layout } as unknown as MapFile;
}
const cellsOf = (list: [number, number][]): Vec2[] => list.map(([x, y]) => ({ x, y }));
const has = (clip: Parameters<typeof clipHasCell>[0]) => {
  const out: string[] = [];
  for (let y = 0; y < clip.h; y++) out.push(Array.from({ length: clip.w }, (_, x) => (clipHasCell(clip, x, y) ? "#" : "-")).join(""));
  return out;
};

// ---- an L shape: the corner it leaves out is not copied

{
  const file = room();
  // the L: x 3..5 on row 3, and x 3 on rows 4, 5 (the box is 3 x 3; the 2 x 2 corner at x 4..5, y 4..5 is out)
  const L = cellsOf([[3, 3], [4, 3], [5, 3], [3, 4], [3, 5]]);
  file.props = [{ prop: "crate1", x: 3, y: 4 }, { prop: "crate1", x: 5, y: 5 }];
  file.items = [{ item: "medkit", x: 4, y: 4 }];
  file.restricted = [[5, 3], [4, 5]];
  file.acoustics = [{ cells: [[3, 3, 5], [4, 3, 5]], reverb: 0.5 }];
  setLayerCell(file, "floor", { x: 3, y: 5 }, 0.5);
  setLayerCell(file, "floor", { x: 5, y: 5 }, 1);
  file.layout[5] = file.layout[5].slice(0, 5) + "W" + file.layout[5].slice(6);
  const clip = collectArea(file, L, { source: "m" })!;
  assert.equal(clip.w, 3);
  assert.equal(clip.h, 3);
  assert.deepEqual(clip.mask, [[0, 0, 2], [1, 0, 0], [2, 0, 0]], "the mask, as runs relative to the corner");
  assert.deepEqual(has(clip), ["###", "#--", "#--"]);
  assert.deepEqual(clip.props, [{ prop: "crate1", x: 0, y: 1 }], "only the masked cells' things");
  assert.equal(clip.items, undefined);
  assert.deepEqual(clip.restricted, [[2, 0]]);
  assert.deepEqual(clip.zones, [{ cells: [[0, 0, 2], [1, 0, 0]], reverb: 0.5 }]);
  assert.deepEqual(clip.layers.floor, [null, null, null, null, null, null, 0.5, null, null], "a height outside the mask is not taken");
  assert.equal(clip.layout[2][2], "W", "(nor a wall)");

  // a full rectangle given as cells is the rectangle: no mask
  const box = cellsOf([[3, 3], [4, 3], [3, 4], [4, 4]]);
  assert.deepEqual(collectArea(file, box), collectArea(file, { x0: 3, y0: 3, x1: 4, y1: 4 }));
  assert.equal(collectArea(file, box)!.mask, undefined);
  assert.equal(collectArea(file, []), null, "no cells, no clip");
  assert.equal(collectArea(file, cellsOf([[-1, 2], [99, 0]])), null, "none inside the map");
  // cells off the map are left out, and the box shrinks to the rest
  const partly = collectArea(file, cellsOf([[-3, -3], [2, 2], [3, 3]]))!;
  assert.deepEqual([partly.w, partly.h, partly.mask], [2, 2, [[0, 0, 0], [1, 1, 1]]]);
}

// ---- a ring with a hole: the target's hole survives the paste

{
  const ring = cellsOf([[2, 2], [3, 2], [4, 2], [2, 3], [4, 3], [2, 4], [3, 4], [4, 4]]);
  const source = room();
  source.props = [{ prop: "crate1", x: 2, y: 2 }, { prop: "barrel1", x: 3, y: 3 }];
  setLayerCell(source, "floorTexture", { x: 3, y: 2 }, "wood");
  setLayerCell(source, "floorTexture", { x: 3, y: 3 }, "wood");
  const clip = collectArea(source, ring)!;
  assert.deepEqual(has(clip), ["###", "#-#", "###"]);
  assert.deepEqual(clip.props, [{ prop: "crate1", x: 0, y: 0 }]);

  const target = room();
  // in the hole (target 9, 6 when pasted at 8, 5): a wall, a height, a texture, a prop, an item, a restricted cell, a zone
  target.layout[6] = target.layout[6].slice(0, 9) + "W" + target.layout[6].slice(10);
  setLayerCell(target, "floor", { x: 9, y: 6 }, 0.5);
  setLayerCell(target, "floorTexture", { x: 9, y: 6 }, "metal");
  target.props = [{ prop: "torch1", x: 9, y: 6, at: "N" }, { prop: "crate1", x: 8, y: 5 }];
  target.items = [{ item: "medkit", x: 9, y: 6 }];
  target.restricted = [[9, 6], [10, 7]];
  target.acoustics = [{ cells: [[6, 9, 9]], reverb: 0.2 }];
  const report = pasteArea(target, clip, { x: 8, y: 5 });
  assert.equal(report.cells, 8, "the ring's eight cells, not the hole");
  assert.equal(target.layout[6][9], "W", "the hole's wall stays");
  assert.equal(target.layers!.floor!.legend[target.layers!.floor!.rows[6][9]], 0.5);
  assert.equal(target.layers!.floorTexture!.legend[target.layers!.floorTexture!.rows[6][9]], "metal");
  assert.equal(target.layers!.floorTexture!.legend[target.layers!.floorTexture!.rows[5][9]], "wood", "the ring's cells are the clip's");
  assert.deepEqual(target.props, [{ prop: "torch1", x: 9, y: 6, at: "N" }, { prop: "crate1", x: 8, y: 5 }], "the ring's old crate went, the clip's came");
  assert.deepEqual(target.items, [{ item: "medkit", x: 9, y: 6 }]);
  assert.deepEqual(target.restricted, [[9, 6]], "a restricted cell of the ring goes, the hole's stays");
  assert.deepEqual(target.acoustics, [{ cells: [[6, 9, 9]], reverb: 0.2 }]);
}

// ---- two islands: the space between them is untouched, and only the islands count

{
  const source = room();
  source.items = [{ item: "medkit", x: 2, y: 2 }, { item: "medkit", x: 3, y: 2 }, { item: "medkit", x: 5, y: 3 }];
  const clip = collectArea(source, cellsOf([[2, 2], [5, 3]]))!;
  assert.deepEqual(has(clip), ["#---", "---#"]);
  assert.deepEqual(clip.items, [{ item: "medkit", x: 0, y: 0 }, { item: "medkit", x: 3, y: 1 }]);
  const target = room();
  target.items = [{ item: "medkit", x: 11, y: 5 }];
  target.layout[5] = target.layout[5].slice(0, 11) + "W" + target.layout[5].slice(12);
  const report = pasteArea(target, clip, { x: 10, y: 5 });
  assert.equal(report.cells, 2);
  assert.equal(target.layout[5][11], "W");
  assert.deepEqual(target.items, [{ item: "medkit", x: 11, y: 5 }, { item: "medkit", x: 10, y: 5 }, { item: "medkit", x: 13, y: 6 }]);
  // over the map's edge: only the islands' cells are counted off
  const edge = pasteArea(room(), clip, { x: 14, y: 5 });
  assert.deepEqual([edge.cells, edge.clipped], [1, 1]);
}

// ---- a window across the mask's edge is left out whole

{
  const file = room();
  file.layout[2] = "W".repeat(16);
  file.windows = [{ x: 3, y: 3, wall: "N", width: 2 }, { x: 6, y: 3, wall: "N", width: 2 }];
  const clip = collectArea(file, cellsOf([[3, 3], [4, 3], [6, 3], [3, 4]]))!;
  assert.deepEqual(clip.windows, [{ x: 0, y: 0, wall: "N", width: 2 }], "the window with a panel outside the mask is not copied");
  assert.deepEqual(clip.skipped.windows, 1);
  // pasted into a ring whose hole would hold a panel: a window over the hole stays out
  const wide = room();
  wide.layout[2] = "W".repeat(16);
  const ringish = collectArea(wide, cellsOf([[3, 3], [5, 3], [3, 4], [4, 4], [5, 4]]))!;
  ringish.windows = [{ x: 0, y: 0, wall: "N", width: 2 }];
  const target = room();
  target.layout[2] = "W".repeat(16);
  pasteArea(target, ringish, { x: 3, y: 3 });
  assert.equal(target.windows, undefined, "a pasted window crossing the mask's edge is left out");
}

// ---- turning and mirroring carry the mask

{
  const file = room();
  file.props = [{ prop: "crate1", x: 3, y: 5 }];
  const clip = collectArea(file, cellsOf([[3, 3], [4, 3], [5, 3], [3, 4], [3, 5]]))!;
  // ### / #-- / #--  turned a quarter clockwise: ### / --# / --#
  const r = rotateClip(clip);
  assert.deepEqual(has(r), ["###", "--#", "--#"]);
  assert.deepEqual(r.props, [{ prop: "crate1", x: 0, y: 0, rotation: 90 }]);
  assert.deepEqual(has(flipClip(clip)), ["###", "--#", "--#"], "mirrored");
  assert.deepEqual(has(orientClip(clip, 2, false)), ["--#", "--#", "###"]);
  assert.deepEqual(has(orientClip(clip, 1, true)), ["--#", "--#", "###"], "mirrored, then turned");
  let c = clip;
  for (let i = 0; i < 4; i++) c = rotateClip(c);
  assert.deepEqual(c.mask, clip.mask, "four turns bring it back");
  assert.deepEqual(flipClip(flipClip(clip)).mask, clip.mask);
  // a box that is not square: 3 x 1 with a gap, turned: 1 x 3
  const strip = collectArea(room(), cellsOf([[2, 2], [4, 2]]))!;
  const up = rotateClip(strip);
  assert.deepEqual([up.w, up.h], [1, 3]);
  assert.deepEqual(has(up), ["#", "-", "#"]);
  assert.equal(rotateClip(collectArea(room(), { x0: 1, y0: 1, x1: 2, y1: 3 })!).mask, undefined, "a clip with no mask turns with none");
}

// ---- kept in storage

{
  const file = room();
  file.props = [{ prop: "crate1", x: 2, y: 2 }];
  const clip = collectArea(file, cellsOf([[2, 2], [3, 3]]), { source: "m" })!;
  const back = parseClip(JSON.parse(JSON.stringify(clip)))!;
  assert.deepEqual(back, clip, "a masked clip reads back the same");
  const store = new Map<string, string>();
  const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  assert.equal(saveClip(clip, fake), true);
  assert.deepEqual(loadClip(fake)!.mask, clip.mask);
  assert.deepEqual(has(loadClip(fake)!), ["#-", "-#"]);

  // a damaged mask: no clip
  for (const mask of ["x", [], [[0, 0]], [[0, 1, 0]], [[2, 0, 0]], [[0, 0, 2]], [[-1, 0, 0]], [[0, 0.5, 1]], [null]]) {
    assert.equal(parseClip({ ...clip, mask }), null, `mask ${JSON.stringify(mask)}`);
  }
  // runs that overlap or touch are tidied up
  assert.deepEqual(parseClip({ ...clip, mask: [[1, 1, 1], [0, 0, 0], [0, 0, 0]] })!.mask, [[0, 0, 0], [1, 1, 1]]);
  // a thing stored outside the mask is not taken
  assert.deepEqual(parseClip({ ...clip, props: [{ prop: "crate1", x: 0, y: 0 }, { prop: "crate1", x: 1, y: 0 }], restricted: [[1, 0], [1, 1]] })!.props, [{ prop: "crate1", x: 0, y: 0 }]);
  assert.deepEqual(parseClip({ ...clip, restricted: [[1, 0], [1, 1]] })!.restricted, [[1, 1]]);
  // an old clip, with no mask, still loads and covers its whole box
  const old = parseClip({ version: 1, w: 2, h: 1, layout: [".."] })!;
  assert.equal(old.mask, undefined);
  assert.deepEqual(has(old), ["##"]);
  assert.equal(clipHasCell(old, 2, 0), false);
  assert.equal(clipHasCell(old, -1, 0), false);
}

console.log("areaMask: all passed");
