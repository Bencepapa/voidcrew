// Fence triangle counts per level of detail, old vs new (render/viewport/fenceLod.ts), for a map's fence pieces in
// the smooth (hybrid) relief mode - the way propModels' buildFence, buildFoliage and reliefGeometry build them.
//   npx tsx scripts/measure-fence-lod.ts [map json] [--wd 64] [--lodScale 1] [--view 9]
import { createRequire } from "node:module";
import fs from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createReliefWallGeometry, downsampleHeightGrid } from "../src/render/reliefMesh";
import { fenceIndex, fenceModelSpec, fenceFaces, isFoliageSpec, type FenceModelSpec } from "../src/game/fences";
import { foliagePlanes } from "../src/game/fenceLayers";
// (render/viewport/walls.ts - not importable outside vite: it pulls in the props catalogue)
const LOD_FACTOR = 4;
const SMOOTH_LODS = [{ distance: 2.2, divisor: 2 }, { distance: 3.6, divisor: 4 }];
const SMOOTH_LOD_MIN_CELLS = 8;
import { FENCE_FLAT_NEAR_LOD, FENCE_MIN_JAMB_DEPTH, fenceFarLevelSpecs } from "../src/render/viewport/fenceLodPolicy";
import { textureTuning } from "../src/render/textureTuning";

const sharp = createRequire(import.meta.url)("sharp");
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const opt = (name: string, def: number) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : def);
const mapFile = args.find((a) => a.endsWith(".json")) ?? "src/maps/fantasy/megosztott-temeto-es-erdo.json";
const WALL_DETAIL = opt("--wd", 64);
const LOD_SCALE = opt("--lodScale", 1);
const VIEW = opt("--view", 9);
const map = JSON.parse(fs.readFileSync(resolve(mapFile), "utf8"));
const builtins = JSON.parse(fs.readFileSync(ROOT + "src/game/sharedBuiltins.json", "utf8"));
// (GameViewport: the map's relief depth or the setting's, times PROP_RELIEF_SCALE)
const look = map.render ?? {};
const RELIEF = (look.wallProfile === "flat" ? 0.0005 : map.reliefDepth ?? 0.04) * 0.6;
const WALL_HEIGHT = look.wallHeight ?? 1;
const PRIMARY = map.textures?.wall ?? "fantasywall1";
if (look.reliefMode !== "smooth") throw new Error("The measurement requires a map with smooth relief.");

type Grid = { width: number; height: number; data: Float32Array; solid?: Uint8Array };
const grids = new Map<string, Grid>();
const depthFile = (id: string) => {
  const files = builtins.textures[id]?.files;
  const file = resolve(ROOT, "public/textures", id, files?.depth ?? "depth.png");
  return fs.existsSync(file) ? file : resolve(ROOT, "public/textures/flat/depth.png");
};
// (as loadHeightGrid: box-filtered down to 256 at most, alpha below 128 a hole)
async function gridOf(id: string): Promise<Grid> {
  if (grids.has(id)) return grids.get(id)!;
  const { data, info } = await sharp(depthFile(id)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const factor = Math.max(1, Math.ceil(Math.max(info.width, info.height) / 256));
  const w = Math.floor(info.width / factor), h = Math.floor(info.height / factor);
  const out = new Float32Array(w * h), solid = new Uint8Array(w * h);
  let holes = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < factor; sy++) for (let sx = 0; sx < factor; sx++) {
      const i = ((y * factor + sy) * info.width + x * factor + sx) * 4;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3];
    }
    const n = factor * factor;
    out[y * w + x] = ((r / n) * 0.299 + (g / n) * 0.587 + (b / n) * 0.114) / 255;
    solid[y * w + x] = a / n >= 128 ? 1 : 0;
    if (!solid[y * w + x]) holes = true;
  }
  const grid = { width: w, height: h, data: out, solid: holes ? solid : undefined };
  grids.set(id, grid);
  return grid;
}

type Shape = { width: number; height: number; depth: number; coarse?: number; cols?: [number, number]; hybrid?: boolean; smoothCells?: number; smoothLod?: number; minJambDepth?: number; skipJambs?: boolean };
// reliefGeometry's buildRelief (smooth relief mode), counting triangles
type Counts = { tris: number; jambs: number };
const built = new Map<string, Counts>();
async function relief(tex: string, shape: Shape): Promise<Counts> {
  const key = tex + JSON.stringify(shape);
  if (built.has(key)) return built.get(key)!;
  let grid = await gridOf(tex);
  const tuning = textureTuning(tex);
  const smooth = shape.hybrid || !grid.solid;
  const smoothLod = smooth ? shape.smoothLod : undefined;
  if (shape.coarse && shape.coarse > 1 && !smoothLod) grid = downsampleHeightGrid(grid, shape.coarse);
  const r = createReliefWallGeometry(grid, {
    wallWidth: shape.width, wallHeight: shape.height, depth: shape.depth * (tuning?.relief ?? 1), reliefZero: tuning?.reliefZero,
    levels: look.reliefLevels ?? 6, minIsland: look.reliefMinIsland ?? 3, smooth: true, smoothHoles: shape.hybrid,
    smoothCells: Math.min(WALL_DETAIL, shape.smoothCells ?? (shape.hybrid && !grid.solid ? 32 : Infinity)),
    smoothLod, aoRadius: look.aoRadius ?? 6, flushEdges: false, cols: shape.cols,
    minJambDepth: shape.minJambDepth, skipJambs: shape.skipJambs,
  });
  const counts = {
    tris: r.triangles,
    jambs: r.geometry.groups.filter((group) => group.materialIndex === 1).reduce((sum, group) => sum + group.count / 3, 0),
  };
  r.geometry.dispose();
  r.aoMap.dispose();
  built.set(key, counts);
  return counts;
}
// structuralDoors' buildPropRelief (hybrid)
const propShape = (s: Shape): Shape => ({ ...s, coarse: undefined, hybrid: true, smoothCells: 32 });
type Level = { distance: number } & Counts;
async function farOld(tex: string, shape: Shape): Promise<Level[]> {
  if (!LOD_SCALE) return [];
  const cells = Math.min(WALL_DETAIL, shape.smoothCells ?? Infinity);
  const most = Math.max(1, Math.floor(cells / SMOOTH_LOD_MIN_CELLS));
  const out: Level[] = [];
  let last = 1;
  let previous = Infinity;
  for (const { distance, divisor } of SMOOTH_LODS) {
    const d = Math.min(divisor, most);
    if (d > last) {
      const counts = await relief(tex, { ...shape, coarse: LOD_FACTOR, smoothLod: d });
      if (counts.tris < previous) out.push({ distance: distance * LOD_SCALE, ...counts });
      previous = Math.min(previous, counts.tris);
    }
    last = Math.max(last, d);
  }
  return out;
}
async function farNew(tex: string, shape: Shape, near: Counts): Promise<Level[]> {
  const out: Level[] = [];
  let previous = near.tris;
  if (!previous) return out;
  for (const level of fenceFarLevelSpecs(WALL_DETAIL, LOD_SCALE, shape.smoothLod)) {
    const counts = await relief(tex, {
      ...shape, smoothLod: level.divisor, skipJambs: true,
      ...(level.planar ? { depth: 0 } : {}),
    });
    if (counts.tris >= previous) continue;
    out.push({ distance: level.distance, ...counts });
    previous = counts.tris;
  }
  return out;
}
const flat = (tex: string) => RELIEF === 0 || textureTuning(tex)?.relief === 0 || depthFile(tex) === resolve(ROOT, "public/textures/flat/depth.png");
const nearShape = (tex: string, shape: Shape, lod: boolean): Shape =>
  lod ? { ...shape, minJambDepth: FENCE_MIN_JAMB_DEPTH, ...(flat(tex) ? { smoothLod: FENCE_FLAT_NEAR_LOD } : {}) } : shape;

// a piece's model: its LOD objects, each a list of levels (from what distance, how many triangles)
type Part = { levels: Level[] };
async function pieceParts(spec: FenceModelSpec, lod: boolean): Promise<Part[]> {
  const tex = spec.texture ?? PRIMARY;
  if (isFoliageSpec(spec)) {
    // (buildFoliage: every plane's panels, both sides, merged; one LOD over all the parts' distances)
    const pieces: { near: Counts; far: Level[] }[] = [];
    for (const plane of foliagePlanes(spec)) {
      const cut = plane.shift > 0
        ? [{ cols: [plane.shift, 1] as [number, number], width: plane.length * (1 - plane.shift) }, { cols: [0, plane.shift] as [number, number], width: plane.length * plane.shift }]
        : plane.u0 <= 1e-6 && plane.u1 >= 1 - 1e-6 ? [{ width: plane.length }] : [{ cols: [plane.u0, plane.u1] as [number, number], width: plane.length }];
      for (const c of cut) {
        const raw: Shape = { width: Math.round(c.width * 1e4) / 1e4, height: spec.height * WALL_HEIGHT, depth: RELIEF, coarse: 2, ...(c.cols ? { cols: c.cols } : {}) };
        const shape = propShape(nearShape(tex, raw, lod));
        const near = await relief(tex, shape);
        // (the old far versions came from the raw shape - not hybrid: stepped from a coarser grid)
        const far = lod ? await farNew(tex, shape, near) : await farOld(tex, raw);
        pieces.push({ near, far }, { near, far });
      }
    }
    const distances = [...new Set(pieces.flatMap((p) => p.far.map((l) => l.distance)))].sort((a, b) => a - b);
    const levelAt = (distance: number): Level => {
      const counts = pieces.map((piece) => piece.far.findLast((level) => level.distance <= distance) ?? piece.near);
      return {
        distance,
        tris: counts.reduce((sum, count) => sum + count.tris, 0),
        jambs: counts.reduce((sum, count) => sum + count.jambs, 0),
      };
    };
    return [{ levels: [0, ...distances].map(levelAt) }];
  }
  const parts: Part[] = [];
  for (const f of fenceFaces(spec)) {
    if (f.kind === "cap") { parts.push({ levels: [{ distance: 0, tris: 2, jambs: 0 }] }); continue; }
    const t = f.tex === "main" ? tex : f.tex === "top" ? spec.top ?? tex : spec.post?.texture ?? tex;
    const whole = f.u0 <= 1e-6 && f.u1 >= 1 - 1e-6;
    const raw: Shape = { width: f.length, height: (f.y1 - f.y0) * WALL_HEIGHT, depth: RELIEF, coarse: 2, ...(whole ? {} : { cols: [f.u0, f.u1] as [number, number] }) };
    const shape = propShape(nearShape(t, raw, lod));
    const near = await relief(t, shape);
    const far = lod ? await farNew(t, shape, near) : await farOld(t, shape);
    parts.push({ levels: [{ distance: 0, ...near }, ...far] });
  }
  return parts;
}
const at = (parts: Part[], distance: number, field: keyof Counts = "tris") =>
  parts.reduce((sum, part) => sum + part.levels.findLast((level) => level.distance <= distance)![field], 0);
const levelsOf = (parts: Part[]) => [...new Set(parts.flatMap((p) => p.levels.map((l) => l.distance)))].sort((a, b) => a - b);
const show = (parts: Part[]) => levelsOf(parts).map((d) => `${at(parts, d)}(${at(parts, d, "jambs")})@${d.toFixed(2)}`).join("  ");

const idx = fenceIndex(map.props.map((p: { x: number; y: number }) => ({ ...p, cell: { x: p.x, y: p.y } })));
const rows = new Map<string, { n: number; label: string; old: string; fresh: string }>();
const placed: { x: number; y: number; old: Part[]; fresh: Part[] }[] = [];
for (const piece of idx.pieces) {
  const spec = fenceModelSpec(idx, piece);
  const label = `${spec.form}${spec.cross ? "/X" : ""}${spec.layers ? "/L" + spec.layers : ""} h${spec.height} ${builtins.textures[spec.texture!]?.label}`;
  const old = await pieceParts(spec, false);
  const fresh = await pieceParts(spec, true);
  placed.push({ x: piece.x, y: piece.y, old, fresh });
  const oldLevels = show(old), freshLevels = show(fresh);
  const key = JSON.stringify([label, oldLevels, freshLevels]);
  const row = rows.get(key) ?? { n: 0, label, old: oldLevels, fresh: freshLevels };
  row.n++;
  rows.set(key, row);
}
console.log(`wall detail ${WALL_DETAIL}, lodScale ${LOD_SCALE}: triangles(jambs)@distance for each piece`);
for (const row of rows.values()) console.log(`${String(row.n).padStart(3)} x ${row.label}\n      old ${row.old}\n      new ${row.fresh}`);
// every fence within the view distance of a camera standing in each cell (no frustum), averaged
let sumOld = 0, sumNew = 0, views = 0;
const rowsOfFloor = map.layers?.floor?.rows ?? map.layout ?? [];
const w = rowsOfFloor[0]?.length ?? 0, h = rowsOfFloor.length;
for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) {
  let o = 0, n = 0;
  for (const p of placed) {
    const d = Math.hypot(p.x - cx, p.y - cy);
    if (d > VIEW) continue;
    o += at(p.old, d);
    n += at(p.fresh, d);
  }
  if (!o) continue;
  sumOld += o; sumNew += n; views++;
}
if (views) {
  console.log(`Fences within ${VIEW} cells, averaged over ${views} camera cells: old ${Math.round(sumOld / views)}, new ${Math.round(sumNew / views)} (${((100 * sumNew) / sumOld).toFixed(1)}%)`);
}
