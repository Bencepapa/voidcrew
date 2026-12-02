// A map's background music: one sound that plays everywhere on the map (no distance, no walls), saved in the map
// file. The pure part is here - reading and cleaning what a file gives, and deciding whether a map change keeps the
// same track. The player (audio/mapMusic.ts) does the rest; the editor's panel is MapMusicFields.tsx.
//
// A missing sound is kept as written: the shared store may still load it, and validateMap warns while it is unknown.

export interface MapMusic {
  // a built-in sample id (audio/samples.ts) or a shared sound id
  sound: string;
  // 0..1; multiplied by the player's own music volume
  volume: number;
  loop: boolean;
}

export const MAP_MUSIC_LIMITS = {
  volume: { min: 0, max: 1, default: 0.6 },
} as const;

const SOUND_ID_MAX = 200;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const limit = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

// What a map file's `music` gives, cleaned: undefined when there is no sound id at all. The volume is limited and
// defaults to MAP_MUSIC_LIMITS.volume.default; a missing loop is on.
export function readMapMusic(raw: unknown): MapMusic | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const record = raw as Record<string, unknown>;
  if (typeof record.sound !== "string") return undefined;
  const sound = record.sound.trim().slice(0, SOUND_ID_MAX);
  if (!sound) return undefined;
  return {
    sound,
    volume: finite(record.volume)
      ? round(limit(record.volume, MAP_MUSIC_LIMITS.volume.min, MAP_MUSIC_LIMITS.volume.max))
      : MAP_MUSIC_LIMITS.volume.default,
    loop: record.loop !== false,
  };
}

// What a map change does with the music: keep the same player (the same track carries on), crossfade to a new one,
// or fade out (the next map has none). `undefined` and null are "no track".
export type MusicSwitch = "keep" | "crossfade" | "stop";
export function musicSwitch(current: string | null | undefined, next: string | null | undefined): MusicSwitch {
  if (!next) return current ? "stop" : "keep";
  if (current === next) return "keep";
  return "crossfade";
}

// A music sound that is neither a built-in sample nor a known shared one: the map has no music (a warning, not a
// crash). `isKnown` answers for the registries (built-in and shared).
export function musicProblem(
  music: Pick<MapMusic, "sound"> | undefined,
  isKnown: (id: string) => boolean,
): { code: "musicSoundUnknown"; id: string } | undefined {
  if (!music || isKnown(music.sound)) return undefined;
  return { code: "musicSoundUnknown", id: music.sound };
}
