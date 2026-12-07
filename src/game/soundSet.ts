// A set of samples by kind (a door's open / close / locked / unlock, a switch's on / off): what a type (the Asset
// Manager) names as the defaults and a placed one's own setting overrides, one kind at a time. A sample is named as a
// sound emitter names one (audio/samples.ts): a built-in sample's id, or a shared (uploaded) sound's.
export type SoundSet<K extends string> = Partial<Record<K, string>>;

// the longest id kept (as a sound emitter's, see sounds.ts)
const SOUND_ID_MAX = 60;

// A `sounds` object as a map file or a shared type gives it, cleaned: the kinds with an id in them only; undefined when
// there is none (nothing is kept for one without sounds).
export function readSoundSet<K extends string>(raw: unknown, kinds: readonly K[]): SoundSet<K> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const source = raw as Record<string, unknown>;
  const out: SoundSet<K> = {};
  for (const kind of kinds) {
    const id = source[kind];
    if (typeof id === "string" && id.trim()) out[kind] = id.trim().slice(0, SOUND_ID_MAX);
  }
  return kinds.some(kind => out[kind] !== undefined) ? out : undefined;
}

// For each kind: the placed one's own setting, else its type's.
export function resolveSoundSet<K extends string>(own: SoundSet<K> | undefined, type: SoundSet<K> | undefined, kinds: readonly K[]): SoundSet<K> {
  const out: SoundSet<K> = {};
  for (const kind of kinds) {
    const id = own?.[kind] ?? type?.[kind];
    if (id) out[kind] = id;
  }
  return out;
}

// every sample a setting names
export function soundSetIds<K extends string>(sounds: SoundSet<K> | undefined, kinds: readonly K[]): string[] {
  return kinds.flatMap(kind => (sounds?.[kind] ? [sounds[kind]!] : []));
}
