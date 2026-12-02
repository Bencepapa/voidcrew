import { currentRoom, engine, getListener, preloadWave } from "./engine";
import { wetSend } from "./roomMix";
import { attenuation, distanceTo, muffle, wallsBetween, type Blocked } from "./soundField";
import { stereoPan } from "./stereo";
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
