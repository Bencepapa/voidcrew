import type { HeightGrid } from "./reliefUvWindow";

export function readReliefZero(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : undefined;
}

export function reliefZeroHeight(
  zero: number | undefined, legacyBase: number, low = 0, high = 1,
): number {
  if (zero === undefined) return legacyBase;
  return Math.min(1, Math.max(0, (zero - low) / (high - low || 1)));
}

// Transparent pixels do not contribute a height. The columns coincide on a
// one-pixel-wide map, in which case each sample counts once.
export function averageReliefBorder({ width, height, data, solid }: HeightGrid): number | undefined {
  const columns = width > 1 ? [0, width - 1] : [0];
  let total = 0;
  let count = 0;
  for (let row = 0; row < height; row++) {
    for (const column of columns) {
      const index = row * width + column;
      if (solid && !solid[index]) continue;
      total += data[index];
      count++;
    }
  }
  return count ? total / count : undefined;
}
