import { MAP_RENDER_LIMITS } from "../game/renderLook";

const KEY = "voidcrew.fisheye.fraction";
const LEGACY_KEY = "voidcrew.fisheye";
const MAX_STRENGTH = MAP_RENDER_LIMITS.fisheye.max;

const fraction = (value: number) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
export const playerFisheyeStrength = (value: number) => fraction(value) * MAX_STRENGTH;

export function loadFisheye(): number {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved !== null) return fraction(Number(saved));
    return fraction(Number(localStorage.getItem(LEGACY_KEY) ?? 0) / MAX_STRENGTH);
  } catch {
    return 0;
  }
}

export function saveFisheye(value: number) {
  try {
    localStorage.setItem(KEY, String(fraction(value)));
  } catch {
    // The setting can still be changed for the current session.
  }
}
