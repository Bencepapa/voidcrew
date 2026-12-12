import type { GlassFinish } from "./glassFinish";

export interface WindowShots { hits: number; chance: number }

export function readWindowShots(value: unknown): WindowShots | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { hits, chance } = value as Partial<WindowShots>;
  if (typeof hits !== "number" || !Number.isSafeInteger(hits) || hits < 1 ||
      typeof chance !== "number" || !Number.isFinite(chance) || chance < 0 || chance > 1) return undefined;
  return { hits, chance };
}

export function countWindowShot(settings: WindowShots, finish: GlassFinish, hits: number, random: () => number) {
  if (finish === "broken" || finish === "none" || settings.chance === 0 || random() >= settings.chance) return undefined;
  const count = hits + 1;
  return { count, action: count >= settings.hits ? "break-glass" as const : "crack-glass" as const };
}
