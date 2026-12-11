import assert from "node:assert/strict";
import type { PerchSpec } from "./perches";
import { defaultSurfaceTexture, perchesAtCell, resolvePerches, texturePerchUVs, type ResolvedPerch } from "./perchPositions";
import type { PropType } from "./props";
import type { CellType, GameMap, PropSpec } from "./types";

const near = (actual: number, expected: number, label: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${label}: ${actual} != ${expected}`);
const at = (perch: ResolvedPerch | undefined, x: number, y: number, z: number) => {
  assert.ok(perch);
  near(perch.world.x, x, "x");
  near(perch.world.y, y, "y");
  near(perch.world.z, z, "z");
};

// a 3x3 room ringed by walls: cells 1..3, the middle (2,2) raised by 0.5
function room(extra: Partial<GameMap> = {}): GameMap {
  const cells: CellType[][] = Array.from({ length: 5 }, (_, y) =>
    Array.from({ length: 5 }, (_, x) => (x === 0 || y === 0 || x === 4 || y === 4 ? "wall" : "floor")));
  const floorHeights = cells.map(row => row.map(() => 0));
  floorHeights[2][2] = 0.5;
  const ceilingHeights = cells.map(row => row.map(() => 1));
  return { width: 5, height: 5, cells, floorHeights, ceilingHeights, ...extra } as GameMap;
}

const sit = { pose: "sit" as const, tags: ["tree"], capacity: 1 };
const propTypes: Record<string, PropType> = {
  tree: {
    kind: "billboard", texture: "t", size: [2, 3, 0.3], elevation: 0.1,
    perches: [{ id: "branch", ...sit, anchor: { u: 0.75, v: 0.5 }, facing: 30 }, { id: "bad", ...sit, point: { x: 0, y: 0, z: 0 } }],
  },
  crate: {
    kind: "box", side: "s", top: "s", size: [0.5, 0.4, 0.5], elevation: 0.2,
    perches: [{ id: "lid", ...sit, point: { x: 0.2, y: 0.4, z: 0.1 }, facing: 10 }],
  },
  shelf: {
    kind: "views", views: "v", parts: [], size: [0.6, 0.4, 0.2], wall: true,
    perches: [{ id: "top", pose: "hang", tags: [], capacity: 2, point: { x: 0, y: 0.4, z: 0.1 } }],
  },
  pillar: {
    kind: "pillar", size: [0.3, 1, 0.3], shaft: 0.2, flare: 0.1,
    perches: [{ id: "head", ...sit, point: { x: 0.1, y: 0.9, z: 0 } }],
  },
  plain: { kind: "box", side: "s", top: "s", size: [0.5, 0.4, 0.5] },
};
const prop = (spec: Partial<PropSpec> & Pick<PropSpec, "prop">): PropSpec => ({ cell: { x: 1, y: 1 }, at: "center", ...spec });

// --- billboard: anchor on the sprite, in the parent's plane
{
  const map = room({ props: [prop({ prop: "tree", cell: { x: 2, y: 2 }, scale: 2, elevation: 0.25 }), prop({ prop: "plain" })] });
  const { perches } = resolvePerches(map, { propTypes });
  assert.equal(perches.length, 1, "a billboard ignores model points; a prop without perches has none");
  const [branch] = perches;
  assert.equal(branch.key, "prop:0:branch");
  assert.equal(branch.source, "billboard");
  assert.equal(branch.facing, 30);
  assert.deepEqual(branch.cell, { x: 2, y: 2 });
  assert.deepEqual(branch.plane, { propIndex: 0, local: { x: 0.5, y: 0, z: 0.01 }, inParentPlane: true });
  // floor 0.5 + elevation 0.25 + scale 2 * (centre 1.5 + type elevation 0.1)
  at(branch, 2 + 0.5 * 2, 0.5 + 0.25 + 2 * 1.6, 2);
}

// --- 3D props: model point turned, scaled and raised with the prop
{
  const map = room({
    props: [
      prop({ prop: "crate" }),
      prop({ prop: "crate", cell: { x: 3, y: 3 }, rotation: 90, scale: 2, elevation: 0.1 }),
      prop({ prop: "shelf", cell: { x: 2, y: 1 }, at: "E" }),
      prop({ prop: "pillar", cell: { x: 3, y: 1 }, scale: 3 }),
    ],
  });
  const { perches } = resolvePerches(map, { propTypes });
  const [still, turned, shelf, pillar] = perches;
  at(still, 1.2, 0.2 + 0.4, 1.1);
  assert.equal(still.facing, 10);
  // turned 90 (clockwise from above): model +x goes to +z, model +z to -x
  at(turned, 3 - 0.1 * 2, 0.1 + 2 * (0.2 + 0.4), 3 + 0.2 * 2);
  assert.equal(turned.facing, 100);
  assert.equal(turned.propIndex, 1);
  // a wall prop on the east wall faces west: its front (+z) points to -x, pushed to the wall
  const reachX = 0.2 / 2;
  at(shelf, 2 + (0.5 - reachX - 0.04) - 0.1, 0.4, 1);
  assert.equal(shelf.facing, undefined);
  assert.equal(shelf.pose, "hang");
  assert.equal(shelf.capacity, 2);
  // a pillar widens with its scale but keeps its height
  at(pillar, 3 + 0.3, 0.9, 1);
}

// --- textures: UV points on floors, ceilings and walls; areas rolled per cell
const pointsPerch: PerchSpec = { id: "eave", ...sit, facing: 0, points: [{ u: 0.25, v: 0.75 }] };
const areaPerch: PerchSpec = { id: "field", ...sit, area: { u0: 0.2, v0: 0.2, u1: 0.4, v1: 0.6 }, density: 3 };
const texturePerches = (id: string) => ({ wheat: [areaPerch], beam: [pointsPerch] } as Record<string, PerchSpec[]>)[id];
{
  const map = room({
    floorAt: (x, y) => (x === 1 && y === 1 ? "beam" : "wheat"),
    ceilingTextureAt: (x, y) => (x === 3 && y === 3 ? "beam" : "sky"),
    textures: { wall: "plainwall" },
    faceTextureAt: (x, y, side) => (x === 1 && y === 3 && side === "W" ? "beam" : undefined),
  });
  const { perches, byCell } = resolvePerches(map, { propTypes, texturePerches, seed: 7 });
  const floorPoint = perches.find(p => p.surface === "floor" && p.texture === "beam");
  // floor: u east, v north
  at(floorPoint, 1 - 0.25, 0, 1 - 0.25);
  assert.equal(floorPoint!.key, "tex:1,1,floor:eave:0");
  const ceilingPoint = perches.find(p => p.surface === "ceiling");
  at(ceilingPoint, 3 - 0.25, 1, 3 + 0.25);
  // west wall: its panel faces east (270 + 0), u runs to the north (the right, facing west)
  const wallPoint = perches.find(p => p.surface === "W");
  at(wallPoint, 0.5, 0.75, 3 + 0.25);
  assert.equal(wallPoint!.facing, 270);
  assert.equal(wallPoint!.panelBottom, 0);
  assert.equal(perches.filter(p => p.surface === "W").length, 1, "only the one face wears the texture");

  // areas: 0..density points inside the area, on every wheat floor (the raised cell's at its height)
  const field = perches.filter(p => p.texture === "wheat");
  const perCell = new Map<string, number>();
  for (const p of field) {
    perCell.set(`${p.cell.x},${p.cell.y}`, (perCell.get(`${p.cell.x},${p.cell.y}`) ?? 0) + 1);
    const u = p.world.x - p.cell.x + 0.5, v = p.cell.y - p.world.z + 0.5;
    assert.ok(u >= 0.2 - 1e-9 && u <= 0.4 + 1e-9 && v >= 0.2 - 1e-9 && v <= 0.6 + 1e-9, "inside the area");
    near(p.world.y, p.cell.x === 2 && p.cell.y === 2 ? 0.5 : 0, "on the floor");
  }
  for (const n of perCell.values()) assert.ok(n >= 0 && n <= 3);
  assert.ok(field.length > 0, "some wheat perches rolled");
  for (const p of perches) assert.ok(perchesAtCell({ perches, byCell }, p.cell).includes(p));
  assert.equal(new Set(perches.map(p => p.key)).size, perches.length, "keys are unique");

  // determinism: the same map and seed give the same perches; another seed another roll
  assert.deepEqual(resolvePerches(map, { propTypes, texturePerches, seed: 7 }).perches, perches);
  const rolls = (seed: number) => Array.from({ length: 20 }, (_, i) => texturePerchUVs(areaPerch, seed, `c${i}`));
  assert.deepEqual(rolls(7), rolls(7));
  assert.notDeepEqual(rolls(7), rolls(8));
  const counts = new Set(Array.from({ length: 200 }, (_, i) => texturePerchUVs(areaPerch, 1, `c${i}`).length));
  assert.deepEqual([...counts].sort(), [0, 1, 2, 3], "0..density per cell");
  assert.deepEqual(texturePerchUVs({ ...areaPerch, density: 0 }, 1, "c"), []);
}

// --- walls: storeys, bands and windows
{
  const map = room({ textures: { wall: "beam" } });
  map.ceilingHeights[1][1] = 1.5;
  // a header strip: the neighbour (2,1) has a lower ceiling than (1,1)'s 1.5 - 0.5 high, the texture's bottom rows
  const mapWithWindow: GameMap = {
    ...map,
    faceLevelTextureAt: (x, y, side, level) => x === 1 && y === 1 && side === "N" && level === 0 ? "window1" : undefined,
  };
  const { perches } = resolvePerches(mapWithWindow, { propTypes, texturePerches });
  const north = perches.filter(p => p.cell.x === 1 && p.cell.y === 1 && p.surface === "N");
  // The pane's texture has no perches; the band above it keeps the original texture's top rows.
  assert.equal(north.length, 1);
  at(north[0], 1 - 0.25, 1 + 0.25, 0.5);
  // the header toward the lower-ceilinged neighbour (2,1): one band, 1..1.5, of the texture's top rows (as
  // wallPanels draws a header shorter than a panel); below it the neighbour is open - no wall
  const header = perches.filter(p => p.cell.x === 1 && p.cell.y === 1 && p.surface === "E");
  assert.equal(header.length, 1);
  at(header[0], 1.5, 1.25, 1 - 0.25);
  assert.equal(defaultSurfaceTexture({ ...map, faceLevelTextureAt: () => "own" }, { x: 1, y: 1 }, "N", 1), "own");
  assert.equal(defaultSurfaceTexture(map, { x: 1, y: 1 }, "N"), "beam");
}

// --- surfaceTexture override (the renderer's choice) wins
{
  const map = room();
  const { perches } = resolvePerches(map, { propTypes, texturePerches, surfaceTexture: (_m, cell, surface) => surface === "floor" && cell.x === 3 && cell.y === 3 ? "beam" : undefined });
  assert.equal(perches.length, 1);
  at(perches[0], 3 - 0.25, 0, 3 - 0.25);
}

console.log("perchPositions tests passed");
