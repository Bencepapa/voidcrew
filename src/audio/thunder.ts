// Thunder after a lightning flash (see render/lightning.ts), made on the spot with Web Audio - no sound file: a crack
// of bright noise at the start (only close by) and a long low-passed rumble that rolls in and out. It goes through
// Howler's master gain, so the master volume, the mute switch and the limiter rule it as they do every other sound
// (see engine.ts).
import { Howler } from "howler";
import { SAMPLE_RATE } from "./synth";

// long enough for the longest rumble (sustain + fade, ~14 s) even at the slowest playback rate
const RUMBLE_SECONDS = 18;
let noise: AudioBuffer | null = null;

// brown-ish noise (integrated white), a few seconds, made once
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  const rate = ctx.sampleRate || SAMPLE_RATE;
  const buffer = ctx.createBuffer(1, Math.round(rate * RUMBLE_SECONDS), rate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  return (noise = buffer);
}

/**
 * Plays one thunder. `closeness` 0..1: 1 right overhead (loud, with a sharp crack and more highs), 0 far away (a soft
 * low roll). Does nothing while there is no audio context (before the first touch, or under tests).
 */
export function playThunder(closeness: number, volume = 1) {
  const ctx = (Howler as unknown as { ctx?: AudioContext }).ctx;
  const out = (Howler as unknown as { masterGain?: GainNode }).masterGain;
  if (!ctx || !out || ctx.state === "closed") return;
  const near = Math.max(0, Math.min(1, closeness));
  const now = ctx.currentTime + 0.01;
  const level = volume * (0.25 + 0.75 * near);

  // the rumble: low-passed noise swelling and fading in a few uneven rolls
  const rumble = ctx.createBufferSource();
  rumble.buffer = noiseBuffer(ctx);
  rumble.playbackRate.value = 0.8 + Math.random() * 0.3;
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 180 + 520 * near;
  low.Q.value = 0.7;
  const gain = ctx.createGain();
  // rolls hold for a while, then the rumble dies away slowly instead of stopping
  const sustain = 4 + 2.5 * Math.random() + 1.5 * (1 - near);
  const fade = 4 + 2 * Math.random();
  const length = sustain + fade;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(level * 0.9, now + 0.08 + 0.5 * (1 - near));
  let t = now + 0.3 + 0.5 * (1 - near);
  let last = level * 0.9;
  while (t < now + sustain) {
    // later rolls get gradually weaker, so the fade starts from a natural level
    const decay = 1 - 0.45 * ((t - now) / sustain);
    last = level * decay * (0.4 + 0.55 * Math.random());
    gain.gain.linearRampToValueAtTime(last, t);
    t += 0.3 + Math.random() * 0.6;
  }
  // slow exponential tail (time constant ~fade/5, inaudible at the end)
  gain.gain.setTargetAtTime(0, now + sustain, fade / 5);
  low.frequency.setValueAtTime(low.frequency.value, now + sustain);
  low.frequency.linearRampToValueAtTime(low.frequency.value * 0.5, now + length);
  rumble.connect(low).connect(gain).connect(out);
  rumble.start(now);
  rumble.stop(now + length + 0.1);

  // the crack: a short burst of high-passed noise, only when the strike is near
  if (near > 0.35) {
    const crack = ctx.createBufferSource();
    crack.buffer = noiseBuffer(ctx);
    const high = ctx.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 900;
    const crackGain = ctx.createGain();
    const crackLevel = volume * (near - 0.35) * 1.4;
    crackGain.gain.setValueAtTime(0, now);
    crackGain.gain.linearRampToValueAtTime(crackLevel, now + 0.004);
    crackGain.gain.exponentialRampToValueAtTime(crackLevel * 0.3, now + 0.06);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    crack.connect(high).connect(crackGain).connect(out);
    crack.start(now, Math.random() * 2);
    crack.stop(now + 0.4);
  }
}
