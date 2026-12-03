// Run: npx tsx src/editor/entitySelection.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "../game/mapFormat";

// (the game's modules read Vite's import.meta.glob / env: a stand-in is put in their place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("../game/mapFormat");
const sel = await import("./entitySelection");
type EntityRef = import("./entitySelection").EntityRef;

const file = (): MapFile =>
  ({
    name: "t", deck: 1, start: { x: 1, y: 1, facing: "E" },
    layout: ["WWWWWWWWWW", "W..D.....W", "W........W", "W........W", "WWWWWWWWWW"],
    doors: [{ x: 3, y: 1, kind: "standard", facing: "E", id: "prop-1" }],
    props: [
      { prop: "crate1", x: 2, y: 2, at: "center" },
      { prop: "crate1", x: 4, y: 2, at: "center", id: "crate-a" },
      { prop: "crate1", x: 5, y: 2, at: "center", with: "prop-2" },
      { prop: "crate1", x: 6, y: 2, at: "center" },
    ],
    items: [{ item: "medkit", x: 2, y: 2 }, { item: "medkit", x: 7, y: 3 }],
    actors: [{ actor: "drone", x: 6, y: 3 }],
    lights: [{ x: 2, y: 2 }, { x: 8, y: 3, id: "light-1" }],
    smokes: [{ x: 2, y: 3, pos: [0, 0.5, 0] }],
    sounds: [{ x: 2, y: 2, kind: "tone" } as never],
    decals: [{ decal: "stain", x: 2, y: 2, surface: "floor", px: 0.5, py: 0.5 }],
  }) as MapFile;

const snapshot = (f: MapFile) => JSON.stringify(f);

// selection: toggle, add, remove, stable order, counts
{
  let s = sel.emptySelection();
  s = sel.toggleEntity(s, { kind: "decal", index: 0 });
  s = sel.addEntities(s, [{ kind: "prop", index: 3 }, { kind: "prop", index: 1 }, { kind: "light", index: 0 }]);
  const before = s;
  s = sel.toggleEntity(s, { kind: "light", index: 0 });
  assert.ok(sel.hasEntity(before, { kind: "light", index: 0 }), "the old selection is unchanged");
  assert.ok(!sel.hasEntity(s, { kind: "light", index: 0 }));
  assert.deepEqual(sel.listEntities(s), [{ kind: "prop", index: 1 }, { kind: "prop", index: 3 }, { kind: "decal", index: 0 }]);
  assert.deepEqual(sel.countByKind(s), { prop: 2, decal: 1 });
  s = sel.removeEntities(s, [{ kind: "prop", index: 1 }]);
  assert.deepEqual(sel.countByKind(s), { prop: 1, decal: 1 });
}

// entities in cells, hidden kinds skipped
{
  const f = file();
  const cells = [{ x: 2, y: 2 }, { x: 2, y: 3 }];
  assert.deepEqual(sel.entitiesInCells(f, cells), [
    { kind: "prop", index: 0 }, { kind: "item", index: 0 }, { kind: "light", index: 0 },
    { kind: "smoke", index: 0 }, { kind: "sound", index: 0 }, { kind: "decal", index: 0 },
  ]);
  assert.deepEqual(sel.entitiesInCells(f, cells, new Set(["light", "sound", "prop"] as const)), [
    { kind: "item", index: 0 }, { kind: "smoke", index: 0 }, { kind: "decal", index: 0 },
  ]);
  assert.deepEqual(sel.entitiesInCells(f, []), []);
}

// ids: kept, unique across the file (doors' ids and link names too), stable, input untouched
{
  const f = file();
  const before = snapshot(f);
  const refs: EntityRef[] = [
    { kind: "prop", index: 0 }, { kind: "prop", index: 1 }, { kind: "prop", index: 3 },
    { kind: "light", index: 0 }, { kind: "sound", index: 0 }, { kind: "item", index: 1 },
  ];
  const { file: g, ids } = sel.ensureIds(f, refs);
  assert.equal(snapshot(f), before, "input not mutated");
  assert.equal(ids[1], "crate-a", "an existing id is kept");
  assert.notEqual(ids[0], "prop-1", "a door's id is taken");
  assert.notEqual(ids[0], "prop-2", "a link's name is taken");
  assert.notEqual(ids[3], "light-1", "another light's id is taken");
  assert.equal(new Set(ids).size, ids.length, "unique");
  assert.equal(g.props![3].id, ids[2]);
  assert.equal(g.sounds![0].id, ids[4]);
  assert.equal(g.actors, f.actors, "untouched lists are shared");
  const again = sel.ensureIds(g, refs);
  assert.deepEqual(again.ids, ids, "calling twice gives the same ids");
  assert.equal(snapshot(again.file), snapshot(g), "and changes nothing");
  // a file with new ids still parses, and keeps them
  const m = parseMap("t", g);
  assert.equal(m.props![0].id, ids[0]);
  assert.equal(m.lights![0].id, ids[3]);
  assert.equal(m.sounds![0].id, ids[4]);
  assert.equal(m.items![1].id, ids[5]);
  assert.throws(() => sel.ensureIds(f, [{ kind: "actor", index: 5 }]));
}

// multi-delete across and within lists; resolve after delete
{
  const f = file();
  const { file: g, ids } = sel.ensureIds(f, [{ kind: "prop", index: 3 }, { kind: "item", index: 1 }, { kind: "decal", index: 0 }]);
  const before = snapshot(g);
  const h = sel.deleteEntities(g, [
    { kind: "prop", index: 0 }, { kind: "prop", index: 2 }, { kind: "item", index: 0 },
    { kind: "actor", index: 0 }, { kind: "smoke", index: 0 },
  ]);
  assert.equal(snapshot(g), before, "input not mutated");
  assert.deepEqual(h.props!.map((p) => p.x), [4, 6], "within a list: no shift under each other");
  assert.deepEqual(h.items!.map((i) => i.x), [7]);
  assert.ok(!("actors" in h) && !("smokes" in h), "emptied lists are dropped");
  assert.equal(h.lights, g.lights);
  assert.deepEqual(sel.resolveIds(h, ids), [{ kind: "prop", index: 1 }, { kind: "item", index: 0 }, { kind: "decal", index: 0 }]);
  assert.deepEqual(sel.resolveIds(h, ["nope"]), []);
  parseMap("t", h);
  const none = sel.deleteEntities(h, []);
  assert.equal(snapshot(none), snapshot(h));
}

console.log("entitySelection tests passed");
