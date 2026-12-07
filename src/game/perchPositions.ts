import { cellAt, ceilingHeight, floorHeight, wallFaceSpans, windowPanels } from "./mapGeometry";
import { DIR_VECTOR, rightOf } from "./movement";
import type { PerchSpec, PerchUV } from "./perches";
import { attachmentLocal } from "./propAttachments";
import { placeProp } from "./propPlacement";
import type { PropType } from "./props";
import type { Direction, GameMap, PropSpec, Vec2 } from "./types";
import { roll } from "./roll";

// Where every perch of a map is (see concept/billboard-attachments-plan.md section 8): the perches of its
// billboard props (an anchor on the sprite), its 3D props (a point in the model's own space) and the textures
// on its walls, floors and ceilings (UV points, or an area with up to `density` rolled points per cell).
//
// World units: x and z in cells (the cell's centre at its index), y in wall heights - the renderer multiplies
// y by its wallHeight, as it does a prop's elevation.

export type PerchSurface = Direction | "floor" | "ceiling";
const DIRS: Direction[] = ["N", "E", "S", "W"];

export interface ResolvedPerch {
  // unique on the map, the same for the same map and seed
  key: string;
  source: "billboard" | "model" | "texture";
  id: string;
  pose: PerchSpec["pose"];
  tags: string[];
  // degrees, world (0: facing south, clockwise seen from above, as a prop's rotation); a billboard's
  // perch keeps its own (the sprite turns to the viewer)
  facing?: number;
  capacity: number;
  world: { x: number; y: number; z: number };
  // the walkable cell it belongs to (a prop's cell, the cell a surface bounds)
  cell: Vec2;
  // a prop's perch: the prop's index in map.props
  propIndex?: number;
  // a billboard's perch: the creature is drawn in the sprite's plane, `local` from the sprite's centre in
  // the prop's template (x across the sprite in cells, y up in wall heights, z toward the viewer;
  // before the prop's scale - the template's scale applies to it, as to an attachment)
  plane?: { propIndex: number; local: { x: number; y: number; z: number }; inParentPlane: true };
  // a texture's perch: the texture set and the surface it lies on (a wall panel's bottom, in wall heights)
  texture?: string;
  surface?: PerchSurface;
  panelBottom?: number;
}

export interface PerchIndex {
  perches: ResolvedPerch[];
  // "x,y" -> the perches of that cell
  byCell: Map<string, ResolvedPerch[]>;
}

export interface PerchResolveOptions {
  // the variation seed: area perches roll their points from it
  seed?: number;
  // prop definitions: PROP_TYPES (passed in: props.ts can't load outside the build)
  propTypes: Record<string, PropType | undefined>;
  // the perches of a texture set (built-in index or shared meta); none: textures have no perches
  texturePerches?: (texture: string) => readonly PerchSpec[] | undefined;
  // the texture set on a surface, if the renderer's choice differs from the map's (see defaultSurfaceTexture)
  surfaceTexture?: (map: GameMap, cell: Vec2, surface: PerchSurface, level?: number) => string | undefined;
}

type PerchMap = Pick<GameMap, "width" | "height" | "cells" | "floorHeights" | "ceilingHeights" | "props" | "windows"
  | "floorAt" | "wallTextureAt" | "faceTextureAt" | "faceLevelTextureAt" | "ceilingTextureAt" | "textures">;

const round = (value: number) => Math.round(value * 1e6) / 1e6;
const angle = (degrees: number) => round(((degrees % 360) + 360) % 360);
const cellKey = (cell: Vec2) => `${cell.x},${cell.y}`;

// The texture set the map puts on a surface: a storey's own, a face's, the cell's walls', the deck's. (The
// renderer may still show another: its accent mix and floor/ceiling settings - pass surfaceTexture for those.)
export function defaultSurfaceTexture(map: Partial<PerchMap>, cell: Vec2, surface: PerchSurface, level?: number): string | undefined {
  const { x, y } = cell;
  if (surface === "floor") return map.floorAt?.(x, y) ?? map.textures?.floor;
  if (surface === "ceiling") return map.ceilingTextureAt?.(x, y) ?? map.textures?.ceiling;
  return (level === undefined ? undefined : map.faceLevelTextureAt?.(x, y, surface, level))
    ?? map.faceTextureAt?.(x, y, surface) ?? map.wallTextureAt?.(x, y) ?? map.textures?.wall;
}

const common = (perch: PerchSpec) => ({
  id: perch.id, pose: perch.pose, tags: [...perch.tags], capacity: perch.capacity,
});

// A billboard prop's perch: on the sprite (see attachmentLocal), the sprite standing at the prop's footprint.
export function billboardPerch(spec: PropSpec, index: number, type: PropType, perch: PerchSpec & { anchor: PerchUV },
  map: Pick<GameMap, "floorHeights">): ResolvedPerch {
  const [width, height] = type.size;
  const local = attachmentLocal({ id: perch.id, anchor: perch.anchor, pickup: null, offsetZ: 0.01 }, width, height, { w: 0, h: 0 });
  const scale = spec.scale ?? 1;
  const { x, z } = placeProp(spec, type);
  const centre = height / 2 + (type.elevation ?? 0);
  return {
    key: `prop:${index}:${perch.id}`, source: "billboard", ...common(perch),
    ...(perch.facing === undefined ? {} : { facing: perch.facing }),
    world: {
      x: round(x + local.x * scale),
      y: round(floorHeight(map, spec.cell.x, spec.cell.y) + (spec.elevation ?? 0) + scale * (centre + local.y)),
      z: round(z),
    },
    cell: { ...spec.cell }, propIndex: index,
    plane: { propIndex: index, local: { x: round(local.x), y: round(local.y), z: local.z }, inParentPlane: true },
  };
}

// A 3D prop's perch: its model-space point (as the Asset Manager picks it: y up from the model's foot, the
// type's own elevation not in it) placed as propScene's placeProp places the model.
export function modelPerch(spec: PropSpec, index: number, type: PropType, perch: PerchSpec & { point: { x: number; y: number; z: number } },
  map: Pick<GameMap, "floorHeights">): ResolvedPerch {
  const { x, z, yaw } = placeProp(spec, type);
  const scale = type.kind === "fence" ? 1 : spec.scale ?? 1;
  const scaleY = type.kind === "pillar" ? 1 : scale;
  const { point } = perch;
  // (three's rotation.y = -yaw)
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const px = point.x * scale, pz = point.z * scale;
  return {
    key: `prop:${index}:${perch.id}`, source: "model", ...common(perch),
    ...(perch.facing === undefined ? {} : { facing: angle(perch.facing + (yaw * 180) / Math.PI) }),
    world: {
      x: round(x + px * cos - pz * sin),
      y: round(floorHeight(map, spec.cell.x, spec.cell.y) + (spec.elevation ?? 0) + scaleY * ((type.elevation ?? 0) + point.y)),
      z: round(z + px * sin + pz * cos),
    },
    cell: { ...spec.cell }, propIndex: index,
  };
}

// The UV points of a texture perch on one copy of the texture: its own points, or its area's rolled ones
// (0..density of them, from the seed and the copy's key).
export function texturePerchUVs(perch: PerchSpec, seed: number, copyKey: string): PerchUV[] {
  if ("points" in perch) return perch.points;
  if (!("area" in perch)) return [];
  const { area, density } = perch;
  const at = (i: number, axis: string) => roll(`${seed}|perch|${copyKey}|${perch.id}|${i}|${axis}`);
  const count = Math.min(density, Math.floor(at(-1, "n") * (density + 1)));
  return Array.from({ length: count }, (_, i) => ({
    u: area.u0 + at(i, "u") * (area.u1 - area.u0),
    v: area.v0 + at(i, "v") * (area.v1 - area.v0),
  }));
}

// A wall's panels (see render/viewport/walls.ts wallPanels): whole ones from the anchored end, a band for the
// rest - its top rows ("t") or bottom rows ("b"). [v0, v1]: the texture's rows it shows (v up).
function panels(bottom: number, top: number, anchor: "bottom" | "top") {
  const length = top - bottom;
  const whole = Math.floor(length + 1e-6);
  const rest = Math.round((length - whole) * 4) / 4;
  const out: { bottom: number; height: number; v0: number; full: boolean }[] = [];
  const band = (at: number, topRows: boolean) => out.push({ bottom: at, height: rest, v0: topRows ? 1 - rest : 0, full: false });
  if (anchor === "bottom") {
    for (let i = 0; i < whole; i++) out.push({ bottom: bottom + i, height: 1, v0: 0, full: true });
    if (rest > 0) band(bottom + whole, whole > 0);
  } else {
    for (let i = 0; i < whole; i++) out.push({ bottom: top - 1 - i, height: 1, v0: 0, full: true });
    if (rest > 0) band(bottom, whole === 0);
  }
  return out;
}

function textureCopy(out: ResolvedPerch[], perches: readonly PerchSpec[], texture: string, seed: number, cell: Vec2,
  surface: PerchSurface, copyKey: string, place: (uv: PerchUV) => { x: number; y: number; z: number } | undefined,
  facing: number, panelBottom?: number) {
  for (const perch of perches) {
    if ("anchor" in perch || "point" in perch) continue;
    texturePerchUVs(perch, seed, copyKey).forEach((uv, i) => {
      const world = place(uv);
      if (!world) return;
      out.push({
        key: `tex:${copyKey}:${perch.id}:${i}`, source: "texture", ...common(perch),
        ...(perch.facing === undefined ? {} : { facing: angle(perch.facing + facing) }),
        world: { x: round(world.x), y: round(world.y), z: round(world.z) },
        cell: { ...cell }, texture, surface, ...(panelBottom === undefined ? {} : { panelBottom }),
      });
    });
  }
}

// the turn of a wall panel's front (see props.ts WALL_FACING): it faces into its cell
const WALL_FACING: Record<Direction, number> = { N: 0, E: 90, S: 180, W: 270 };

export function resolvePerches(map: PerchMap, options: PerchResolveOptions): PerchIndex {
  const { seed = 0, propTypes, texturePerches, surfaceTexture = defaultSurfaceTexture } = options;
  const perches: ResolvedPerch[] = [];

  (map.props ?? []).forEach((spec, index) => {
    const type = propTypes[spec.prop];
    if (!type?.perches?.length) return;
    for (const perch of type.perches) {
      if ("anchor" in perch && type.kind === "billboard") perches.push(billboardPerch(spec, index, type, perch, map));
      else if ("point" in perch && type.kind !== "billboard") perches.push(modelPerch(spec, index, type, perch, map));
    }
  });

  if (texturePerches) {
    const own = (texture: string | undefined) => {
      const list = texture && texture !== "sky" ? texturePerches(texture) : undefined;
      return list?.length ? list : undefined;
    };
    const windows = new Set(windowPanels(map).map(w => `${cellKey(w.cell)},${w.wall}`));
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (cellAt(map, x, y) === "wall") continue;
        const cell = { x, y };
        const floor = floorHeight(map, x, y), ceiling = ceilingHeight(map, x, y);
        for (const surface of ["floor", "ceiling"] as const) {
          const texture = surfaceTexture(map as GameMap, cell, surface);
          const list = own(texture);
          if (!list) continue;
          const level = surface === "floor" ? floor : ceiling;
          // (the floor's texture top is north; the ceiling's, seen from below, south)
          const flip = surface === "floor" ? -1 : 1;
          textureCopy(perches, list, texture!, seed, cell, surface, `${cellKey(cell)},${surface}`,
            uv => ({ x: x + uv.u - 0.5, y: level, z: y + flip * (uv.v - 0.5) }), 0);
        }
        for (const side of DIRS) {
          const v = DIR_VECTOR[side], right = DIR_VECTOR[rightOf(side)];
          for (const span of wallFaceSpans(map, cell, side)) {
            for (const panel of panels(span.bottom, span.top, span.part === "header" ? "top" : "bottom")) {
              // (a window takes the first whole panel above the floor)
              if (panel.full && panel.bottom === floor && windows.has(`${cellKey(cell)},${side}`)) continue;
              const level = Math.floor(panel.bottom + panel.height / 2 + 1e-6);
              const texture = surfaceTexture(map as GameMap, cell, side, level);
              const list = own(texture);
              if (!list) continue;
              textureCopy(perches, list, texture!, seed, cell, side, `${cellKey(cell)},${side},${panel.bottom}`, uv => {
                if (uv.v < panel.v0 - 1e-6 || uv.v > panel.v0 + panel.height + 1e-6) return;
                return { x: x + v.x * 0.5 + right.x * (uv.u - 0.5), y: panel.bottom + uv.v - panel.v0, z: y + v.y * 0.5 + right.y * (uv.u - 0.5) };
              }, WALL_FACING[side], panel.bottom);
            }
          }
        }
      }
    }
  }

  const byCell = new Map<string, ResolvedPerch[]>();
  for (const perch of perches) {
    const key = cellKey(perch.cell);
    const list = byCell.get(key);
    if (list) list.push(perch);
    else byCell.set(key, [perch]);
  }
  return { perches, byCell };
}

export const perchesAtCell = (index: PerchIndex, cell: Vec2): readonly ResolvedPerch[] => index.byCell.get(cellKey(cell)) ?? [];
