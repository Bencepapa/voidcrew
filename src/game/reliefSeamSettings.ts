export interface ReliefSeamSettings {
  reliefSeamWidth?: number;
  reliefSeamDepth?: "flat" | "average";
}

export const DEFAULT_RELIEF_SEAM_WIDTH = 0.12;
export const MAX_RELIEF_SEAM_WIDTH = 0.3;

export function readReliefSeamSettings(source: Record<string, unknown> | ReliefSeamSettings): ReliefSeamSettings {
  const { reliefSeamWidth, reliefSeamDepth } = source;
  return {
    ...(typeof reliefSeamWidth === "number" && Number.isFinite(reliefSeamWidth)
      ? { reliefSeamWidth: Math.max(0, Math.min(MAX_RELIEF_SEAM_WIDTH, reliefSeamWidth)) }
      : {}),
    ...(reliefSeamDepth === "flat" || reliefSeamDepth === "average" ? { reliefSeamDepth } : {}),
  };
}
