// The map's base audio levels. The player settings scale them in the audio engine.
export interface MapAudio {
  rear?: number;
  reverb?: number;
  effectsVolume?: number;
  musicVolume?: number;
}

export const MAP_AUDIO_LIMITS = { min: 0, max: 1 } as const;
export const DEFAULT_EFFECTS_VOLUME = 0.8;
export const DEFAULT_MUSIC_VOLUME = 0.7;
const AUDIO_KEYS = ["rear", "reverb", "effectsVolume", "musicVolume"] as const;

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
