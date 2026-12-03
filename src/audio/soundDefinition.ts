export const SOUND_CATEGORIES = ["effect", "music", "gui", "footstep"] as const;
export type SoundCategory = typeof SOUND_CATEGORIES[number];
export const FOOTSTEP_USES = ["floor", "snow", "water"] as const;
export type FootstepUse = typeof FOOTSTEP_USES[number];
export const SOUND_MIME = { mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav" } as const;
export const SOUND_MAX_BYTES = 8 * 1024 * 1024;
export type SoundFormat = keyof typeof SOUND_MIME;
export type SoundDefinition = {
  name: string; category: SoundCategory; format: SoundFormat;
  bytes: number; duration: number; volume: number; rate: number;
  // a footstep sound's surface (floor is the default); ignored for the other categories
  use?: FootstepUse;
  // when the sound was first published (the world's oldest floor footstep is its default); unset: sorted by id
  order?: number;
};

export const isSharedSampleId = (id: unknown): id is string =>
  typeof id === "string" && /^(fantasy|scifi)_sound_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
export const isSoundCategory = (value: unknown): value is SoundCategory =>
  SOUND_CATEGORIES.some(category => category === value);
export const isFootstepUse = (value: unknown): value is FootstepUse =>
  FOOTSTEP_USES.some(use => use === value);
export const isSoundFormat = (value: unknown): value is SoundFormat =>
  typeof value === "string" && Object.hasOwn(SOUND_MIME, value);
const within = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && value >= min && value <= max;

export function readSoundDefinition(raw: unknown): SoundDefinition | undefined {
  if (!raw || typeof raw !== "object") return;
  const { name, category, format, bytes, duration, volume, rate, use, order } = raw as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim() || name.length > 100 || !isSoundCategory(category) || !isSoundFormat(format)
    || !Number.isInteger(bytes) || !within(bytes, 1, SOUND_MAX_BYTES) || !within(duration, Number.MIN_VALUE, Number.MAX_VALUE)
    || !within(volume, 0, 1) || !within(rate, 0.5, 2)) return;
  const definition: SoundDefinition = { name: name.trim(), category, format, bytes, duration, volume, rate };
  if (category === "footstep") definition.use = isFootstepUse(use) ? use : "floor";
  if (within(order, 0, Number.MAX_SAFE_INTEGER)) definition.order = Math.floor(order);
  return definition;
}

