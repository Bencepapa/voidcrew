// Lightning: a strike flashes white light in from one of the map's four baked directions (see lightningDirections.ts
// and the sky mask in skyBake.ts) - only what sees that part of the sky is lit by it, with a little fill wherever
// any sky is seen - lights the sky panes up for a moment and is followed, a "distance" later, by thunder.
// Strikes come from the map's lightning setting (rare / frequent, at random intervals), from the story (`@lightning`)
// and from the debug panel: the last two ask through requestLightningStrike, which the live viewport answers.
import type { LightningFrequency } from "../game/types";
import type { LightGridUniforms } from "./lightGrid";
import { skyBolt, skyFlash } from "./viewport/sky";
import { generateBolt } from "./lightningBolt";
import { lightningVector } from "./lightningDirections";
import { playThunder } from "../audio/thunder";

export interface StrikeOptions {
  // which of the four directions (0-3); default: a random one
  direction?: number;
  // 0 overhead .. 1 far away; default: random. Sets the thunder's delay (0.3-3 s), loudness and crack
  distance?: number;
  // the flash's strength, 0..1 (default 1)
  strength?: number;
}

// the mean seconds between two strikes
const INTERVAL: Record<Exclude<LightningFrequency, "off">, number> = { rare: 40, frequent: 12 };
const FLASH_SECONDS = 0.42;

// a strike's brightness over its ~0.4 s: two or three quick flickers, each a sharp rise and a fast fall
function envelope(flickers: { at: number; peak: number; fall: number }[], t: number) {
  let v = 0;
  for (const f of flickers) {
    const dt = t - f.at;
    if (dt < 0) continue;
    v = Math.max(v, dt < 0.012 ? f.peak * (dt / 0.012) : f.peak * Math.exp(-(dt - 0.012) / f.fall));
  }
  return v;
}

const listeners = new Set<(options?: StrikeOptions) => void>();
/** Asks the live viewport(s) for one strike (the story's `@lightning`, the debug panel). */
export function requestLightningStrike(options?: StrikeOptions) {
  for (const listener of listeners) listener(options);
}

// how long the bolt itself stays (it fades over BOLT_FADE after): ~120-200 ms, covering the first re-flash or two
const BOLT_MIN = 0.12;
const BOLT_MAX = 0.2;
const BOLT_FADE = 0.06;

/** Writes a bolt about `azimuth` (degrees) into the sky shader's uniforms. */
function setBolt(azimuth: number, random: () => number, branches: number) {
  const segments = generateBolt(azimuth, random, branches).slice(0, skyBolt.a.value.length);
  segments.forEach((s, i) => {
    const [ax, ay, az] = lightningVector(s.a[0], s.a[1]);
    const [bx, by, bz] = lightningVector(s.b[0], s.b[1]);
    skyBolt.a.value[i].set(ax, ay, az, s.brightness);
    skyBolt.b.value[i].set(bx, by, bz);
  });
  skyBolt.count.value = segments.length;
}

/** `boltBranches`: the most side branches a bolt gets (the graphics profile: 0 on Low). */
export function createLightning(uniforms: LightGridUniforms, random = Math.random, boltBranches: () => number = () => 3) {
  let boltEnd = -Infinity;
  let flickers: { at: number; peak: number; fall: number }[] = [];
  let time = 0;
  let strength = 1;
  let thunder: { at: number; closeness: number } | null = null;
  let nextAuto = Infinity;
  let frequency: LightningFrequency = "off";

  function strike(options: StrikeOptions = {}) {
    const dirs = uniforms.lightningDirs;
    const index = options.direction ?? Math.floor(random() * 4);
    const dir = dirs[((index % 4) + 4) % 4];
    if (dir) uniforms.lightningDir.value.copy(dir);
    uniforms.lightningIndex.value = (((index % 4) + 4) % 4) + 1;
    strength = Math.max(0, Math.min(1, options.strength ?? 1));
    const count = 2 + (random() < 0.5 ? 1 : 0);
    flickers = [];
    let at = 0;
    for (let i = 0; i < count; i++) {
      flickers.push({ at, peak: i === 0 ? 0.7 + 0.3 * random() : 0.45 + 0.55 * random(), fall: 0.025 + 0.04 * random() });
      at += 0.06 + 0.1 * random();
    }
    flickers = flickers.map((f) => ({ ...f, at: time + f.at }));
    // the bolt: a new shape each strike, toward the strike's direction
    if (dir) {
      setBolt((Math.atan2(dir.x, -dir.z) * 180) / Math.PI, random, boltBranches());
      boltEnd = time + Math.max(BOLT_MIN, Math.min(BOLT_MAX, flickers[flickers.length - 1].at - time + 0.04));
    }
    const distance = Math.max(0, Math.min(1, options.distance ?? random()));
    thunder = { at: time + 0.3 + 2.7 * distance, closeness: 1 - distance };
  }

  const listener = (options?: StrikeOptions) => strike(options);
  listeners.add(listener);

  return {
    strike,
    /** Each frame: the map's setting (strikes at random intervals), and the flash and thunder running. */
    update(dt: number, mapFrequency: LightningFrequency | undefined, brightness = 1) {
      time += Math.max(0, dt);
      const f = mapFrequency ?? "off";
      if (f !== frequency) {
        frequency = f;
        nextAuto = f === "off" ? Infinity : time + INTERVAL[f] * (0.3 + random());
      }
      if (time >= nextAuto && frequency !== "off") {
        strike();
        // (an exponential-ish spread: mostly near the mean, now and then a quick second one)
        nextAuto = time + INTERVAL[frequency] * (random() < 0.15 ? 0.15 : 0.4 + 1.2 * random());
      }
      const last = flickers[flickers.length - 1];
      const flash = last && time - last.at < FLASH_SECONDS ? envelope(flickers, time) * strength : 0;
      // (the map's brightness lights the surfaces more or less; the sky's own flash and the bolt stay as they are)
      skyFlash.value = flash > 0.003 ? flash : 0;
      uniforms.lightningFlash.value = skyFlash.value * brightness;
      // the bolt flickers with the flash, then fades out
      const fade = time < boltEnd ? 1 : Math.max(0, 1 - (time - boltEnd) / BOLT_FADE);
      skyBolt.intensity.value = fade > 0 && flash > 0 ? Math.min(1, 0.35 + flash * 1.2) * fade : 0;
      if (thunder && time >= thunder.at) {
        playThunder(thunder.closeness, strength);
        thunder = null;
      }
    },
    dispose() {
      listeners.delete(listener);
      uniforms.lightningFlash.value = 0;
      skyFlash.value = 0;
      skyBolt.intensity.value = 0;
      skyBolt.count.value = 0;
    },
  };
}
