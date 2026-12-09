// The map's base levels for rear muffling and room echo. The player settings scale them in the audio engine.
export interface MapAudio {
  rear?: number;
  reverb?: number;
}

export const MAP_AUDIO_LIMITS = { min: 0, max: 1 } as const;
const AUDIO_KEYS = ["rear", "reverb"] as const;

export function readMapAudio(raw: unknown): MapAudio | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: MapAudio = {};
  for (const key of AUDIO_KEYS) {
    const value = src[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      out[key] = Math.max(MAP_AUDIO_LIMITS.min, Math.min(MAP_AUDIO_LIMITS.max, value));
    }
  }
  return Object.keys(out).length ? out : undefined;
}
