// How a door's sample reaches the ear from the door's cell (pure, like soundField.ts): as loud as its distance makes
// it, dulled by the walls between the door and the listener, on the side the door is, with the echo of the listener's
// room. The engine (engine.ts) plays what this says; audio/doorSound.ts decides which sample.
import { wetSend } from "./roomMix";
import { attenuation, distanceTo, muffle, wallsBetween, type Blocked, type Listener, type Spot } from "./soundField";
import { stereoPan } from "./stereo";
import type { VoiceState } from "./soundSystem";

// how far off a door's sound is still heard (cells)
export const DOOR_SOUND_RANGE = 8;
// a door's sound up close, before the sample's own volume: 0..1
export const DOOR_SOUND_LEVEL = 0.8;

// What a door's sample is to the listener from `source` (the door's cell, half a wall up), or null when it is out of
// range. `blocked` is the map's - a wall or a shut door; the door's own cell is where the sound comes from, so it is
// not in the way.
export function doorSampleState(source: Spot, listener: Listener, blocked: Blocked, reverb: number): VoiceState | null {
  const distance = distanceTo(listener, source);
  const level = DOOR_SOUND_LEVEL * attenuation(distance, DOOR_SOUND_RANGE);
  if (level <= 0) return null;
  const wall = muffle(wallsBetween(listener.x, listener.z, source.x, source.z, blocked));
  return {
    x: source.x,
    y: source.y,
    z: source.z,
    pan: stereoPan(listener, source.x, source.z, { distance, level }),
    level,
    gate: 1,
    attack: 0,
    release: 0,
    cutoff: wall.cutoff,
    wallGain: wall.gain,
    send: wetSend(reverb, distance),
  };
}
