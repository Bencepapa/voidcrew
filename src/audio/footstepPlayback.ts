// The party's footsteps: one one-shot sample through the effects engine (engine.ts), so the master volume, the mute
// switch and the room's echo work as for every other non-music sound. The caller chooses the sound (audio/footsteps.ts);
// this only plays it with a little pitch and volume variation, and never stacks them on a fast walk.
import { zoneAt } from "./acoustics";
import { engine, getListener, type Voice } from "./engine";
import { wetSend } from "./roomMix";
import { sharedSample } from "./sharedSamples";
import type { GameMap } from "../game/types";

export const FOOTSTEP_MIN_GAP_MS = 90;
// a footstep is a short recording; this is only a guard so a bad file cannot keep a voice forever
const FOOTSTEP_MAX_MS = 8000;

let lastPlayed = -Infinity;
let lastVoice: Voice | null = null;

// `heard`: from somewhere else than the middle at full loudness (an outside camera's view of the step)
export function playFootstep(soundId: string, map: GameMap, x: number, y: number, now = performance.now(), random = Math.random, heard = { pan: 0, gain: 1 }): boolean {
  const sample = sharedSample(soundId);
  if (!sample) return false;
  if (now - lastPlayed < FOOTSTEP_MIN_GAP_MS) return false;
  const rate = Math.max(0.5, Math.min(2, (sample.rate ?? 1) * (1 + (random() * 2 - 1) * 0.04)));
  const level = Math.max(0, Math.min(1, (sample.volume ?? 0.6) * (0.92 + random() * 0.08)));
  const listener = getListener();
  const place = zoneAt(map, x, y);
  if (lastVoice) engine.stop(lastVoice);
  const voice = engine.start({ kind: "sample", sample: soundId, rate, wave: "sine", pitch: 440, noise: "white" }, {
    durationMs: Math.min(FOOTSTEP_MAX_MS, Math.ceil((sample.duration * 1000) / rate) + 150),
  });
  if (!voice) return false;
  engine.set(voice, {
    x: listener.x, y: listener.y, z: listener.z,
    pan: heard.pan, level: level * heard.gain, gate: 1, attack: 0, release: 0,
    cutoff: 18000, wallGain: 1,
    send: wetSend(place.acoustics.reverb, 0),
  });
  lastPlayed = now;
  lastVoice = voice;
  return true;
}
