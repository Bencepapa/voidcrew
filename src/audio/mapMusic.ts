// The map's background music player: one non-positional track that sounds the same everywhere (no distance, walls or
// room echo). It crossfades when the map changes, keeps the same track running across maps that use it, waits for the
// first user gesture (browser autoplay), and pauses while the page is hidden.
//
// The listener's volume and mute are stored independently of the effects settings.
import { sampleSource } from "./samples";
import { musicSwitch, type MapMusic } from "../game/mapMusic";
import { DEFAULT_MUSIC_VOLUME } from "../game/mapAudio";
import { readVolumeMultiplier, volumeMultiplier } from "./mapAudioMix";
import { createMusicOutput } from "./musicOutput";

export interface MusicSettings {
  // 0..2 times the map's music level
  volume: number;
  muted: boolean;
}

const STORAGE_KEY = "voidcrew-map-music";
const DEFAULT_SETTINGS: MusicSettings = { volume: 1, muted: false };
const FADE_MS = 1200;

function loadSettings(): MusicSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as (Partial<MusicSettings> & { volumeMultiplier?: number }) | null;
    return { volume: readVolumeMultiplier(saved, DEFAULT_MUSIC_VOLUME), muted: saved?.muted === true };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let settings = loadSettings();
const listeners = new Set<() => void>();
export const getMusicSettings = (): MusicSettings => settings;
export function subscribeMusicSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
function changeSettings(next: MusicSettings) {
  settings = next;
  try {
    const { volume, ...rest } = next;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...rest, volumeMultiplier: volume }));
  } catch {
    /* (not kept) */
  }
  applyVolumes();
  for (const listener of listeners) listener();
}
export const setMusicVolume = (volume: number) => changeSettings({ ...settings, volume: volumeMultiplier(volume, 0) });
export const setMusicMuted = (muted: boolean) => changeSettings({ ...settings, muted });

interface Slot {
  sound: string;
  url: string;
  output: ReturnType<typeof createMusicOutput>;
  // The track level times the map's music level.
  base: number;
  // the crossfade, 0..1
  level: number;
  target: number;
}

let desired: string | null = null;
let active: Slot | null = null;
let retiring: Slot | null = null;
let fadeTimer: number | undefined;
let lastTick = 0;
let hidden = typeof document !== "undefined" && document.hidden;
let gestureBound = false;

const volumeOf = (slot: Slot) =>
  settings.muted ? 0 : slot.base * settings.volume * slot.level;

function applyVolumes() {
  if (active) active.output.setVolume(volumeOf(active));
  if (retiring) retiring.output.setVolume(volumeOf(retiring));
}

function destroy(slot: Slot) {
  try {
    slot.output.dispose();
  } catch {
    /* (already gone) */
  }
}

function playSlot(slot: Slot) {
  if (hidden) return;
  const attempt = slot.output.play();
  if (attempt) attempt.catch((error: unknown) => {
    if ((error as DOMException)?.name === "NotAllowedError") bindGesture();
    else console.warn("[music] could not play", error);
  });
}

function bindGesture() {
  if (gestureBound || typeof window === "undefined") return;
  gestureBound = true;
  const unlock = () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    window.removeEventListener("touchstart", unlock);
    if (retiring) {
      destroy(retiring);
      retiring = null;
    }
    if (active) {
      active.level = 1;
      applyVolumes();
      playSlot(active);
    }
    stopFade();
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
  window.addEventListener("touchstart", unlock, { passive: true });
}

function stopFade() {
  if (fadeTimer === undefined) return;
  clearInterval(fadeTimer);
  fadeTimer = undefined;
}

function tick() {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  const delta = Math.min(1, Math.max(0, (now - lastTick) / FADE_MS));
  lastTick = now;
  if (active) active.level = Math.min(active.target, active.level + delta);
  if (retiring) retiring.level = Math.max(retiring.target, retiring.level - delta);
  applyVolumes();
  if (retiring && retiring.level <= 0) {
    destroy(retiring);
    retiring = null;
  }
  if ((!active || active.level >= active.target) && !retiring) stopFade();
}

function startFade() {
  if (fadeTimer !== undefined) return;
  lastTick = typeof performance !== "undefined" ? performance.now() : Date.now();
  fadeTimer = window.setInterval(tick, 30);
}

function makeSlot(music: MapMusic, mapVolume: number): Slot | null {
  if (typeof Audio === "undefined") return null;
  const source = sampleSource(music.sound, import.meta.env.BASE_URL);
  if (!source) return null;
  const output = createMusicOutput(source.url);
  const { audio } = output;
  audio.preload = "auto";
  audio.loop = music.loop;
  const slot: Slot = { sound: music.sound, url: source.url, output, base: music.volume * mapVolume, level: 0, target: 1 };
  playSlot(slot);
  return slot;
}

// The map now wants this music (null: none). The same track keeps playing; a different one crossfades in. Called for
// every map edit too, so it must be cheap and must not restart a track that is already playing.
export function setMapMusic(music: MapMusic | null | undefined, mapVolume = DEFAULT_MUSIC_VOLUME) {
  const next = music ?? null;
  const nextSound = next?.sound ?? null;
  const nextUrl = next && sampleSource(next.sound, import.meta.env.BASE_URL)?.url;
  const change = musicSwitch(active && active.url !== nextUrl && nextUrl ? null : desired, nextSound);
  desired = nextSound;
  if (change === "keep") {
    if (active && next) {
      active.base = next.volume * mapVolume;
      active.output.audio.loop = next.loop;
      applyVolumes();
      return;
    }
    // (the same track was unknown before - a shared sound that has just loaded: start it now)
    if (next && !active) {
      const slot = makeSlot(next, mapVolume);
      if (slot) {
        active = slot;
        startFade();
      }
    }
    return;
  }
  if (change === "stop") {
    if (active) {
      if (retiring) destroy(retiring);
      retiring = active;
      retiring.target = 0;
      active = null;
      startFade();
    }
    return;
  }
  // the same track was still fading out (A -> B -> A quickly): bring it back instead of starting it again
  if (retiring && retiring.sound === nextSound && retiring.url === nextUrl) {
    const revived = retiring;
    retiring = active;
    active = revived;
    active.target = 1;
    if (retiring) retiring.target = 0;
    if (next) {
      active.base = next.volume * mapVolume;
      active.output.audio.loop = next.loop;
    }
    startFade();
    return;
  }
  const slot = next ? makeSlot(next, mapVolume) : null;
  if (!slot) {
    if (active) {
      if (retiring) destroy(retiring);
      retiring = active;
      retiring.target = 0;
      active = null;
      startFade();
    }
    return;
  }
  if (retiring) destroy(retiring);
  retiring = active;
  if (retiring) retiring.target = 0;
  active = slot;
  startFade();
}

// A map opened before the first gesture: the player was waiting, so try the current track again.
export function resumeMapMusic() {
  if (!active) return;
  if (retiring) {
    destroy(retiring);
    retiring = null;
  }
  active.level = 1;
  applyVolumes();
  playSlot(active);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    hidden = document.hidden;
    if (hidden) {
      active?.output.audio.pause();
      retiring?.output.audio.pause();
      stopFade();
    } else {
      // (finish a crossfade that was cut short: keep the incoming track only)
      if (retiring) {
        destroy(retiring);
        retiring = null;
      }
      if (active) {
        active.level = 1;
        applyVolumes();
        playSlot(active);
      }
    }
  });
}
