// A switch's sounds (a lever, a button, a pressure plate, a trap cell): the sample it plays as it goes on and as it goes
// off (a lever pulled back, a momentary button springing back, a plate left). The operable prop type (the Asset Manager)
// names the defaults; a placed one's own `sounds` (OperableSpec, the inspector) override them one kind at a time -
// map ?? type ?? none. Played from the prop's cell like a door's (audio/doorSound.ts).
import type { PropType } from "./props";
import { readSoundSet, resolveSoundSet, soundSetIds } from "./soundSet";

export const SWITCH_SOUND_KINDS = ["on", "off"] as const;
export type SwitchSoundKind = (typeof SWITCH_SOUND_KINDS)[number];

export interface SwitchSounds {
  on?: string;
  off?: string;
}

// the operable models that are switches (not the wall traps)
const SWITCH_MODELS: readonly string[] = ["lever", "button", "plate", "trapcell"];
export const isSwitchModel = (model: string) => SWITCH_MODELS.includes(model);

export const readSwitchSounds = (raw: unknown): SwitchSounds | undefined => readSoundSet(raw, SWITCH_SOUND_KINDS);

export const resolveSwitchSounds = (own: SwitchSounds | undefined, type: SwitchSounds | undefined): SwitchSounds =>
  resolveSoundSet(own, type, SWITCH_SOUND_KINDS);

export const switchSoundIds = (sounds: SwitchSounds | undefined): string[] => soundSetIds(sounds, SWITCH_SOUND_KINDS);

// a switch prop type's default sounds (none for any other prop)
export const switchTypeSounds = (type: PropType | undefined): SwitchSounds | undefined =>
  type?.kind === "operable" ? type.sounds : undefined;

// the sample a switch plays as it goes on / off: its own, else its type's; undefined: silent
export const switchSoundFor = (own: SwitchSounds | undefined, type: PropType | undefined, on: boolean): string | undefined =>
  resolveSwitchSounds(own, switchTypeSounds(type))[on ? "on" : "off"];
