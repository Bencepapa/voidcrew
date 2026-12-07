import { REST_CALL_MS } from "../game/creatureCalls";
import { currentRoom, engine, getListener, preloadWave } from "./engine";
import { wetSend } from "./roomMix";
import { attenuation, distanceTo, muffle, wallsBetween, type Blocked } from "./soundField";
import { stereoPan } from "./stereo";
import type { WaveSpec } from "./soundSystem";

const callWave = (sample: string): WaveSpec => ({ kind: "sample", sample, wave: "sine", pitch: 440, noise: "white" });

export const preloadCreatureCall = (sample: string) => preloadWave(callWave(sample));

export function playCreatureCall(sample: string, source: { x: number; y: number; z: number }, blocked: Blocked) {
  const listener = getListener();
  const distance = distanceTo(listener, source);
  const level = 0.6 * attenuation(distance, 12);
  if (level <= 0) return;
  const wall = muffle(wallsBetween(listener.x, listener.z, source.x, source.z, blocked));
  const voice = engine.start(callWave(sample), { durationMs: REST_CALL_MS });
  if (!voice) return;
  engine.set(voice, {
    ...source, level, gate: 1, attack: 0.015, release: 0.04, cutoff: wall.cutoff, wallGain: wall.gain,
    pan: stereoPan(listener, source.x, source.z, { distance, level }),
    send: wetSend(currentRoom()?.acoustics.reverb ?? 0, distance),
  });
}
