// UVs are normalized, with the origin at the lower-left image corner.
export interface PerchUV { u: number; v: number }
export interface PerchPoint { x: number; y: number; z: number }
export interface PerchArea { u0: number; v0: number; u1: number; v1: number }
export type PerchSource = "billboard" | "model" | "texture";

interface PerchFields {
  id: string;
  pose: "sit" | "hang";
  tags: string[];
  facing?: number; // Degrees around the local up axis.
  capacity: number;
}

export type PerchPosition =
  | { anchor: PerchUV }
  | { point: PerchPoint }
  | { points: PerchUV[] }
  | { area: PerchArea; density: number }; // Maximum number of points per cell.
export type PerchSpec = PerchFields & PerchPosition;

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const uv = (value: number) => clamp(value, 0, 1);
const count = (value: number, min: number) => clamp(Math.floor(value), min, Number.MAX_SAFE_INTEGER);

function readUV(raw: unknown): PerchUV | undefined {
  if (object(raw) && finite(raw.u) && finite(raw.v)) return { u: uv(raw.u), v: uv(raw.v) };
}

function readPosition(row: Record<string, unknown>, source: PerchSource): PerchPosition | undefined {
  if (source === "billboard") {
    const anchor = readUV(row.anchor);
    return anchor && { anchor };
  }
  if (source === "model") {
    const point = row.point;
    if (object(point) && finite(point.x) && finite(point.y) && finite(point.z)) {
      return { point: { x: point.x, y: point.y, z: point.z } };
    }
    return;
  }
  if (row.points !== undefined) {
    if (row.area !== undefined || !Array.isArray(row.points) || !row.points.length) return;
    const points: PerchUV[] = [];
    for (const raw of row.points) {
      const point = readUV(raw);
      if (!point) return;
      points.push(point);
    }
    return { points };
  }
  const { area, density } = row;
  if (!object(area) || !finite(density)) return;
  const { u0, v0, u1, v1 } = area;
  if (!finite(u0) || !finite(v0) || !finite(u1) || !finite(v1)) return;
  return {
    area: { u0: uv(Math.min(u0, u1)), v0: uv(Math.min(v0, v1)), u1: uv(Math.max(u0, u1)), v1: uv(Math.max(v0, v1)) },
    density: count(density, 0),
  };
}

export function readPerchTags(tags: unknown): string[] | undefined {
  if (!Array.isArray(tags)) return;
  const cleanTags = new Set<string>();
  for (const tag of tags) {
    if (typeof tag !== "string" || !tag.trim()) return;
    cleanTags.add(tag.trim());
  }
  return [...cleanTags];
}

function readPerch(raw: unknown, source: PerchSource): PerchSpec | undefined {
  if (!object(raw)) return;
  const { id, pose, tags, facing, capacity = 1 } = raw;
  if (typeof id !== "string" || !/^[a-z0-9_-]+$/i.test(id) || (pose !== "sit" && pose !== "hang")) return;
  const cleanTags = readPerchTags(tags);
  if (!cleanTags) return;
  if (!finite(capacity) || (facing !== undefined && !finite(facing))) return;
  const position = readPosition(raw, source);
  if (!position) return;
  return {
    id, pose, tags: cleanTags, capacity: count(capacity, 1), ...position,
    ...(facing === undefined ? {} : { facing: clamp(facing, 0, 360) }),
  };
}

export function readPerches(raw: unknown, source: PerchSource | "prop"): PerchSpec[] | undefined {
  if (!Array.isArray(raw)) return;
  const perches: PerchSpec[] = [];
  const ids = new Set<string>();
  for (const row of raw) {
    const positionSource = source === "prop" ? (object(row) && "anchor" in row ? "billboard" : "model") : source;
    const perch = readPerch(row, positionSource);
    if (!perch || ids.has(perch.id)) continue;
    perches.push(perch);
    ids.add(perch.id);
  }
  return perches;
}

export function reshapePropPerches(perches: readonly PerchSpec[] | undefined, source: "billboard" | "model",
  width: number, height: number) {
  return readPerches(perches?.map(perch => {
    if (source === "model" && "anchor" in perch) {
      const { anchor, ...fields } = perch;
      return { ...fields, point: { x: (anchor.u - .5) * width, y: anchor.v * height, z: 0 } };
    }
    if (source === "billboard" && "point" in perch) {
      const { point, ...fields } = perch;
      return { ...fields, anchor: { u: .5 + point.x / width, v: point.y / height } };
    }
    return perch;
  }), source);
}
