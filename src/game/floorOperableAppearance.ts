export type FloorOperableModel = "plate" | "trapcell";

export interface FloorOperableAppearance {
  look?: "floor" | "box";
  texture?: string;
  gap?: number;
  sink?: number;
  sinkMs?: number;
}

export const isFloorOperableModel = (model: string): model is FloorOperableModel =>
  model === "plate" || model === "trapcell";

export const FLOOR_OPERABLE_LIMITS = { gap: 20, sink: 50, sinkMs: 10000 } as const;

export function readFloorOperableAppearance(raw: unknown): FloorOperableAppearance | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  const row = raw as Record<string, unknown>;
  const result: FloorOperableAppearance = {};
  if (row.look === "floor" || row.look === "box") result.look = row.look;
  if (typeof row.texture === "string" && /^[a-z0-9_-]+$/i.test(row.texture.trim())) result.texture = row.texture.trim();
  for (const key of ["gap", "sink", "sinkMs"] as const) {
    const value = row[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      result[key] = Math.min(FLOOR_OPERABLE_LIMITS[key], Math.max(0, value));
    }
  }
  return Object.keys(result).length ? result : undefined;
}

export function resolveFloorOperableAppearance(
  model: FloorOperableModel,
  defaults?: FloorOperableAppearance,
  override?: FloorOperableAppearance,
) {
  return {
    look: override?.look ?? defaults?.look ?? "floor",
    texture: override?.texture ?? defaults?.texture,
    gap: override?.gap ?? defaults?.gap ?? (model === "trapcell" ? 0 : 1),
    sink: override?.sink ?? defaults?.sink ?? 3,
    sinkMs: override?.sinkMs ?? defaults?.sinkMs ?? 150,
  } as const;
}

export type ResolvedFloorOperableAppearance = ReturnType<typeof resolveFloorOperableAppearance>;
import type { PropType } from "./props";


export function floorOperableAppearance(type: PropType | undefined, override?: FloorOperableAppearance) {
  if (type?.kind === "operable" && isFloorOperableModel(type.model)) {
    return resolveFloorOperableAppearance(type.model, type.floorAppearance, override);
  }
}
