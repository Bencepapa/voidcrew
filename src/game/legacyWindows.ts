import type { MapFile } from "./mapFormat";
import { DIR_VECTOR, rightOf } from "./movement";
import { STARFIELD_SKY } from "./skyImage";
import type { Direction } from "./types";

// Old maps stored the leftmost panel and a width. Bring those files onto the
// same storey texture layer used by the face paint tool.
export function migrateLegacyWindows(file: MapFile): MapFile {
  const legacy = file as MapFile & { windows?: unknown; textures?: MapFile["textures"] & { window?: unknown } };
  if (!Object.hasOwn(legacy, "windows") && !Object.hasOwn(legacy.textures ?? {}, "window")) return file;
  const { windows, textures, ...rest } = legacy;
  const { window: windowSet, ...look } = textures ?? {};
  const base = typeof windowSet === "string" && windowSet ? windowSet : "window1";
  const faces = new Map((file.faceTextures ?? []).map(face => [faceKey(face), face]));
  const chanceWalls = new Set(file.chanceWalls?.map(({ x, y }) => `${x},${y}`));
  const open = (x: number, y: number) => {
    const cell = file.layout[y]?.[x];
    return cell !== undefined && cell !== "W" && !chanceWalls.has(`${x},${y}`);
  };
  const floor = file.layers?.floor;
  let converted = 0;
  let skipped = 0;
  for (const raw of Array.isArray(windows) ? windows : []) {
    const { x, y, wall, width = 1 } = (raw ?? {}) as { x: number; y: number; wall: Direction; width?: number };
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Object.hasOwn(DIR_VECTOR, wall) ||
      !Number.isInteger(width) || width < 1 || width > Math.max(file.layout.length, file.layout[0]?.length ?? 0)) {
      skipped++;
      continue;
    }
    const out = DIR_VECTOR[wall], right = DIR_VECTOR[rightOf(wall)];
    const panels = Array.from({ length: width }, (_, index) => ({ index, x: x + index * right.x, y: y + index * right.y }));
    if (!panels.every(p => open(p.x, p.y) && !open(p.x + out.x, p.y + out.y))) {
      skipped++;
      continue;
    }
    for (const panel of panels) {
      const row = floor?.rows[panel.y] ?? "";
      const bottom = floor?.legend[row[panel.x]] ?? floor?.default ?? 0;
      const level = Math.floor(bottom + 0.5 + 1e-6);
      const part = width === 1 || base === "crewwindow1" ? "" : panel.index === 0 ? "_left" : panel.index === width - 1 ? "_right" : "_mid";
      const face = { x: panel.x, y: panel.y, face: wall, level, texture: base + part };
      const key = faceKey(face);
      if (!faces.has(key)) faces.set(key, face);
      converted++;
    }
  }
  if (skipped || (windows !== undefined && !Array.isArray(windows))) {
    console.warn("Skipped invalid legacy windows while converting map face textures.");
  }
  if (converted && !look.sky && !look.skyGradient) look.sky = STARFIELD_SKY;
  return { ...rest, ...(textures || converted ? { textures: look } : {}), ...(faces.size ? { faceTextures: [...faces.values()] } : {}) };
}

function faceKey(face: NonNullable<MapFile["faceTextures"]>[number]): string {
  return `${face.x},${face.y},${face.face},${face.level ?? ""}`;
}
