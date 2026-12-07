// A door's sounds: the samples it plays when its panel starts opening or shutting, when it is tried while locked and
// when its lock gives. A door type (the Asset Manager) names the defaults; a placed door's own `sounds` (DoorSpec, the
// inspector) override them one kind at a time - unset: the door type's. A sample is named as a sound emitter names one
// (audio/samples.ts): a built-in sample's id, or a shared (uploaded) sound's. What plays is audio/doorSound.ts.
import type { DoorType } from "./doorTypes";
import type { Vec2 } from "./types";

export const DOOR_SOUND_KINDS = ["open", "close", "locked", "unlock"] as const;
export type DoorSoundKind = (typeof DOOR_SOUND_KINDS)[number];

export interface DoorSounds {
  // its panel starts opening / shutting
  open?: string;
  close?: string;
  // tried while locked (walked into, used, a wrong code) / its lock gives (a key, the code, a hack)
  locked?: string;
  unlock?: string;
}

// the longest id kept (as a sound emitter's, see sounds.ts)
const SOUND_ID_MAX = 60;

// A `sounds` object as a map file or a shared door type gives it, cleaned: the kinds with an id in them only; undefined
// when there is none (nothing is kept for a door without sounds).
export function readDoorSounds(raw: unknown): DoorSounds | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const source = raw as Record<string, unknown>;
  const out: DoorSounds = {};
  for (const kind of DOOR_SOUND_KINDS) {
    const id = source[kind];
    if (typeof id === "string" && id.trim()) out[kind] = id.trim().slice(0, SOUND_ID_MAX);
  }
  return DOOR_SOUND_KINDS.some(kind => out[kind] !== undefined) ? out : undefined;
}

// a door's own sounds (DoorSpec.sounds), and a door type's
type HasSounds = { sounds?: DoorSounds };
export type DoorSoundType = Partial<Pick<DoorType, "sounds" | "motion">> | undefined;

// The sounds a door plays: for each kind, its own setting, else its door type's.
export function resolveDoorSounds(door: HasSounds, type: HasSounds | undefined): DoorSounds {
  const out: DoorSounds = {};
  for (const kind of DOOR_SOUND_KINDS) {
    const id = door.sounds?.[kind] ?? type?.sounds?.[kind];
    if (id) out[kind] = id;
  }
  return out;
}

// what a door plays for a kind: a sample by id, or the built-in slide
export type DoorSound = { sample: string } | { slide: true };

// What a door sounds like for a kind. A door of two leaves (the "split" motion) with no sample of its own keeps the
// built-in slide it always had when it opens and shuts (audio/doorSound.ts); any other door without a sample is silent.
export function doorSoundFor(door: HasSounds, type: DoorSoundType, kind: DoorSoundKind): DoorSound | undefined {
  const id = resolveDoorSounds(door, type)[kind];
  if (id) return { sample: id };
  return (kind === "open" || kind === "close") && type?.motion === "split" ? { slide: true } : undefined;
}

// every sample a `sounds` setting names (for loading the shared ones a map needs)
export function doorSoundIds(sounds: DoorSounds | undefined): string[] {
  return DOOR_SOUND_KINDS.flatMap(kind => (sounds?.[kind] ? [sounds[kind]!] : []));
}

// the doors' own sounds that no sample answers to (for the problems list)
export function unknownDoorSounds(
  doors: readonly (HasSounds & { cell: Vec2 })[] | undefined,
  known: (id: string) => boolean,
): { cell: Vec2; kind: DoorSoundKind; id: string }[] {
  const out: { cell: Vec2; kind: DoorSoundKind; id: string }[] = [];
  for (const door of doors ?? []) for (const kind of DOOR_SOUND_KINDS) {
    const id = door.sounds?.[kind];
    if (id && !known(id)) out.push({ cell: door.cell, kind, id });
  }
  return out;
}
