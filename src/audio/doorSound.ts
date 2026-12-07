// The doors' sounds: which sample a door plays for what is game/doorSounds.ts's (its own or its door type's); here
// they are played from the door's cell through the engine, so the master volume, the mute switch and the room's echo
// rule them as they do the map's sounds, and the listener hears them fade with the distance, dulled by the walls
// between (doorSample.ts) and from the side the door is on. A door of two leaves with no sample of its own keeps the
// built-in slide, a short hiss as long as the door moves.
import { currentRoom, engine, getListener, preloadWave } from "./engine";
import { wetSend } from "./roomMix";
import { attenuation, distanceTo, wallsBetween, muffle, type Blocked, type Spot } from "./soundField";
import { stereoPan } from "./stereo";
import { sampleSource } from "./samples";
import { sharedSample, subscribeSharedSamples } from "./sharedSamples";
import { doorSampleState } from "./doorSample";
import { doorSoundFor, doorSoundIds, resolveDoorSounds, type DoorSoundKind } from "../game/doorSounds";
import type { DoorType } from "../game/doorTypes";
import type { DoorSoundEvent } from "../game/doorSoundEvents";
import type { DoorSpec, Vec2 } from "../game/types";
import type { WaveSpec } from "./soundSystem";

const slide: WaveSpec = { kind: "noise", noise: "pink", wave: "sine", pitch: 440 };

export const preloadSplitDoorSound = () => preloadWave(slide);

export function playSplitDoorSound(source: { x: number; y: number; z: number }, open: boolean, durationMs: number, blocked: Blocked) {
  const listener = getListener();
  const distance = distanceTo(listener, source);
  const level = 0.35 * attenuation(distance, 8);
  if (level <= 0) return;
  const walls = wallsBetween(listener.x, listener.z, source.x, source.z, blocked);
  const wall = muffle(walls);
  const voice = engine.start(slide, { durationMs });
  if (!voice) return;
  engine.set(voice, {
    ...source,
    pan: stereoPan(listener, source.x, source.z, { distance, level }),
    level,
    gate: 1,
    attack: 0.035,
    release: 0.09,
    cutoff: Math.min(wall.cutoff, open ? 1600 : 1000),
    wallGain: wall.gain,
    send: wetSend(currentRoom()?.acoustics.reverb ?? 0, distance),
  });
}

// a door's sample plays at the speed its sound says (an uploaded one's own; 1 for a built-in)
const sampleSpec = (id: string, rate: number): WaveSpec => ({ kind: "sample", sample: id, rate, wave: "sine", pitch: 440, noise: "white" });
// a door's sound is short: a long or looping recording is cut off after this, so no voice stays on
export const DOOR_SOUND_MAX_MS = 6000;

// (a door's sample, loaded ahead: its sound is wanted the moment the door moves)
export function watchDoorSamples(doors: readonly Pick<DoorSpec, "sounds" | "type">[], typeOf: (id?: string) => DoorType | undefined): () => void {
  const preload = () => {
    const ids = new Set(doors.flatMap(door => doorSoundIds(resolveDoorSounds(door, typeOf(door.type)))));
    for (const id of ids) {
      if (sampleSource(id, import.meta.env.BASE_URL)) preloadWave(sampleSpec(id, sharedSample(id)?.rate ?? 1));
    }
  };
  preload();
  return subscribeSharedSamples(preload);
}

// (the switches' samples - a lever's, a button's, a plate's - loaded ahead the same way)
export function watchSwitchSamples(ids: () => readonly string[]): () => void {
  const preload = () => {
    for (const id of new Set(ids())) {
      if (sampleSource(id, import.meta.env.BASE_URL)) preloadWave(sampleSpec(id, sharedSample(id)?.rate ?? 1));
    }
  };
  preload();
  return subscribeSharedSamples(preload);
}

// A door's sample from `source`: false when no sample answers to its id (one not loaded, or a typo: see the problems
// list) or it is out of range.
export function playDoorSample(id: string, source: Spot, blocked: Blocked): boolean {
  if (!sampleSource(id, import.meta.env.BASE_URL)) return false;
  const state = doorSampleState(source, getListener(), blocked, currentRoom()?.acoustics.reverb ?? 0);
  if (!state) return false;
  const shared = sharedSample(id);
  const voice = engine.start(sampleSpec(id, shared?.rate ?? 1), { durationMs: DOOR_SOUND_MAX_MS });
  if (!voice) return false;
  // (an uploaded sound has a default volume of its own; a built-in one is as loud as the door is)
  engine.set(voice, { ...state, level: state.level * (shared?.volume ?? 1) });
  return true;
}

export interface DoorSoundPlayer {
  // a door's panel starts moving: opened, or shut again
  motion(cell: Vec2, open: boolean, durationMs: number): void;
  // the game's word of a locked door: tried while locked, or unlocked; or a switch's sample (see game/doorSoundEvents.ts)
  hear(event: DoorSoundEvent): void;
}

// The game's viewport's door sounds: the doors of its map, the walls between them and the listener now, and where a
// door's sound comes from (its cell, half a wall up).
export function createDoorSoundPlayer(deps: {
  // the door standing in a cell
  doorAt: (cell: Vec2) => DoorSpec | undefined;
  // its door type, when its id names one
  typeOf: (id: string | undefined) => DoorType | undefined;
  blocked: Blocked;
  // a cell's floor, in world units
  floorY: (x: number, y: number) => number;
  wallHeight: number;
}): DoorSoundPlayer {
  const play = (cell: Vec2, kind: DoorSoundKind, durationMs: number): void => {
    const spec = deps.doorAt(cell);
    if (!spec) return;
    const sound = doorSoundFor(spec, deps.typeOf(spec.type), kind);
    if (!sound) return;
    const source = { x: cell.x, y: deps.floorY(cell.x, cell.y) + deps.wallHeight / 2, z: cell.y };
    if ("sample" in sound) playDoorSample(sound.sample, source, deps.blocked);
    else playSplitDoorSound(source, kind === "open", durationMs, deps.blocked);
  };
  return {
    motion: (cell, open, durationMs) => play(cell, open ? "open" : "close", durationMs),
    hear: event => {
      if ("kind" in event) play(event.cell, event.kind, 0);
      else playDoorSample(event.sample, { x: event.cell.x, y: deps.floorY(event.cell.x, event.cell.y) + deps.wallHeight / 2, z: event.cell.y }, deps.blocked);
    },
  };
}
