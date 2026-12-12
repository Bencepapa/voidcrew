import { attenuation, distanceTo, muffle, wallsBetween, type Blocked, type Spot } from "./soundField";
import { engine, getListener, type Voice } from "./engine";
import { stereoPan } from "./stereo";
import type { WaveSpec } from "./soundSystem";

const rush: WaveSpec = { kind: "noise", noise: "pink", wave: "sine", pitch: 440 };

export function createAirRush(blocked: Blocked) {
  const voices = new Map<string, Voice>();
  const heard = new Set<string>();
  return {
    vent(key: string, source: Spot, air: number) {
      const listener = getListener();
      const distance = distanceTo(listener, source);
      const level = 0.28 * air * attenuation(distance, 7);
      if (level < 0.003) return;
      const wall = muffle(wallsBetween(listener.x, listener.z, source.x, source.z, blocked));
      const voice = voices.get(key) ?? engine.start(rush);
      if (!voice) return;
      voices.set(key, voice);
      heard.add(key);
      engine.set(voice, {
        ...source, level, gate: 1, attack: 0.1, release: 0.25,
        pan: stereoPan(listener, source.x, source.z, { distance, level }),
        cutoff: Math.min(2100, wall.cutoff), wallGain: wall.gain,
      });
    },
    endFrame() {
      for (const [key, voice] of voices) {
        if (heard.has(key)) continue;
        engine.stop(voice);
        voices.delete(key);
      }
      heard.clear();
    },
    dispose() {
      for (const voice of voices.values()) engine.stop(voice);
      voices.clear();
    },
  };
}
