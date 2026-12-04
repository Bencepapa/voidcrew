// Run: npx tsx src/editor/pasteModes.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "../game/mapFormat";
// (the editor's modules read the game's props, which read Vite's import.meta.glob: a stand-in is put in its place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { pasteArea, collectArea, parseClip, orientClip } = await import("./areaClipboard");
const { collectEntities, checkPaste } = await import("./pasteModes");

const base = () => ({
  layout: [".....", ".....", "....W"],
  start: { x: 4, y: 0, facing: "N" },
  doors: [{ x: 3, y: 0, facing: "N" }],
  smokes: [{ x: 1, y: 0, pos: [0, 0, 0] }],
  items: [{ x: 0, y: 2, item: "a" }],
  props: [
    { prop: "lever1", x: 0, y: 0, operable: { targets: [{ kind: "door", x: 3, y: 0 }, { kind: "emitter", x: 1, y: 0 }] } },
  ],
}) as unknown as MapFile;
type Targets = { operable: { targets: Record<string, unknown>[] } };

// entities are added: what stood there and the cells stay; a copied target follows, the door stays the old one
{
  const file = base();
  const clip = parseClip(JSON.parse(JSON.stringify(collectEntities(file, [{ kind: "prop", index: 0 }, { kind: "smoke", index: 0 }]))))!;
  assert.equal(clip.entities, true);
  const layout = [...file.layout];
  pasteArea(file, clip, { x: 0, y: 2 });
  assert.deepEqual(file.layout, layout);
  assert.equal(file.items!.length, 1);
  assert.equal(file.doors!.length, 1);
  assert.equal(file.props!.length, 2);
  const targets = (file.props![1] as unknown as Targets).operable.targets;
  assert.deepEqual(targets[0], { kind: "door", x: 3, y: 0 });
  assert.equal(targets[1].id, file.smokes![1].id);
  assert.equal(file.smokes![0].id, undefined);
  // again: new ids, each lever its own smoke
  pasteArea(file, clip, { x: 0, y: 1 });
  assert.equal((file.props![2] as unknown as Targets).operable.targets[1].id, file.smokes![2].id);
  assert.notEqual(file.smokes![2].id, file.smokes![1].id);
}
// the lever alone keeps working the old smoke
{
  const file = base();
  pasteArea(file, collectEntities(file, [{ kind: "prop", index: 0 }])!, { x: 2, y: 1 });
  assert.deepEqual((file.props![1] as unknown as Targets).operable.targets, [{ kind: "door", x: 3, y: 0 }, { kind: "emitter", x: 1, y: 0 }]);
}
// checks
{
  const file = base();
  const entity = collectEntities(file, [{ kind: "prop", index: 0 }, { kind: "smoke", index: 0 }])!;
  assert.equal(checkPaste(file, entity, { x: 4, y: 0 }).outside, 1);
  assert.equal(checkPaste(file, entity, { x: 3, y: 2 }).blocked, 1);
  assert.equal(checkPaste(file, orientClip(entity, 1, false), { x: 0, y: 0 }).removed, 0);
  const area = collectArea(file, { x0: 1, y0: 1, x1: 2, y1: 1 })!;
  assert.deepEqual(checkPaste(file, area, { x: 2, y: 2 }), { outside: 0, blocked: 0, changed: 0, removed: 0, kept: 0, doomed: [] });
  const over = checkPaste(file, area, { x: 0, y: 0 });
  assert.equal(over.removed, 2);
  assert.equal(over.doomed.length, 2);
  assert.equal(checkPaste(file, area, { x: 3, y: 2 }).changed, 1);
}
console.log("pasteModes ok");
