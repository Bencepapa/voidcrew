// A door's sounds: the samples it plays when its panel starts opening or shutting, when it is tried while locked and
// when its lock gives. A door type (the Asset Manager) names the defaults; a placed door's own `sounds` (DoorSpec, the
// inspector) override them one kind at a time - unset: the door type's. A sample is named as a sound emitter names one
// (audio/samples.ts): a built-in sample's id, or a shared (uploaded) sound's. What plays is audio/doorSound.ts.
import type { DoorType } from "./doorTypes";
import { readSoundSet, resolveSoundSet, soundSetIds } from "./soundSet";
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

// A `sounds` object as a map file or a shared door type gives it, cleaned (see soundSet.ts).
export const readDoorSounds = (raw: unknown): DoorSounds | undefined => readSoundSet(raw, DOOR_SOUND_KINDS);

// a door's own sounds (DoorSpec.sounds), and a door type's
type HasSounds = { sounds?: DoorSounds };
export type DoorSoundType = Partial<Pick<DoorType, "sounds" | "motion">> | undefined;

// The sounds a door plays: for each kind, its own setting, else its door type's.
export const resolveDoorSounds = (door: HasSounds, type: HasSounds | undefined): DoorSounds =>
  resolveSoundSet(door.sounds, type?.sounds, DOOR_SOUND_KINDS);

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
export const doorSoundIds = (sounds: DoorSounds | undefined): string[] => soundSetIds(sounds, DOOR_SOUND_KINDS);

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
