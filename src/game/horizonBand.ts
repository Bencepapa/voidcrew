export interface HorizonBand {
  image: string;
  mode?: "panorama" | "tiled";
  height?: number;
  offset?: number;
  rotation?: number;
  repeats?: number;
}

export const HORIZON_BAND_FIELDS = {
  height: { min: 1, max: 60, defaultValue: 28 },
  offset: { min: -30, max: 25, defaultValue: 0 },
  rotation: { min: -180, max: 180, defaultValue: 0 },
  repeats: { min: 1, max: 64, defaultValue: 4 },
};

function readNumber(value: unknown, { min, max, defaultValue }: { min: number; max: number; defaultValue: number }) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : defaultValue;
}

export function readHorizonBand(value: unknown): Required<HorizonBand> | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { image, mode, height, offset, rotation, repeats } = value as Partial<HorizonBand>;
  if (typeof image !== "string" || !image.trim()) return undefined;
  return {
    image: image.trim(),
    mode: mode === "tiled" ? "tiled" : "panorama",
    height: readNumber(height, HORIZON_BAND_FIELDS.height),
    offset: readNumber(offset, HORIZON_BAND_FIELDS.offset),
    rotation: readNumber(rotation, HORIZON_BAND_FIELDS.rotation),
    repeats: Math.round(readNumber(repeats, HORIZON_BAND_FIELDS.repeats)),
  };
}
