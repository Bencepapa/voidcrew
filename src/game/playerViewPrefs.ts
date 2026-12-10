// The view settings a player changed in Settings, kept in this browser. Only what was
// actually changed is kept, and it goes over the world's and the map's own values (see App.tsx), so a map
// that saves its own field of view still yields to the player's choice. (The device's graphics choices
// have their own store: render/graphics.ts; the fisheye: render/playerFisheye.ts.)
import type { ViewportSettings } from "../components/GameViewport";

export const PLAYER_VIEW_KEYS = [
  "brightness", "aoIntensity", "viewDistance", "fov", "playerBob", "decalsEnabled", "vegetationImpostors", "playerSunBeams",
  "playerBloom", "gridMovement", "aimMiniGame", "moveDurationMs",
] as const satisfies readonly (keyof ViewportSettings)[];
export type PlayerViewKey = (typeof PLAYER_VIEW_KEYS)[number];
export type PlayerView = Partial<Pick<ViewportSettings, PlayerViewKey>>;

const KEY = "voidcrew-player-view";
const BOOLEAN_KEYS: readonly PlayerViewKey[] = ["decalsEnabled", "vegetationImpostors", "playerSunBeams", "gridMovement", "aimMiniGame"];

// a stored value: the known fields of the right type, the rest dropped
export function parsePlayerView(raw: string | null): PlayerView {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
  } catch {
    /* broken: nothing kept */
  }
  // (older saves kept the map's own keys: only an "off" is the player's wish, "on" is the map's say)
  if (data.bobEnabled === false) data.playerBob ??= 0;
  if (data.sunBeams === false) data.playerSunBeams ??= false;
  const out: Record<string, number | boolean> = {};
  for (const key of PLAYER_VIEW_KEYS) {
    const value = data[key];
    const wanted = BOOLEAN_KEYS.includes(key) ? "boolean" : "number";
    if (typeof value === wanted && (wanted === "boolean" || Number.isFinite(value))) out[key] = value as number | boolean;
  }
  return out as PlayerView;
}

export function loadPlayerView(): PlayerView {
  try {
    return parsePlayerView(window.localStorage.getItem(KEY));
  } catch {
    return {};
  }
}

// keeps these choices on top of the ones kept before
export function savePlayerView(patch: PlayerView) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...loadPlayerView(), ...patch }));
  } catch {
    /* storage unavailable: lasts for this page */
  }
}

export function clearPlayerView(keys: readonly PlayerViewKey[] = PLAYER_VIEW_KEYS) {
  try {
    const remaining = loadPlayerView();
    for (const key of keys) delete remaining[key];
    if (Object.keys(remaining).length) window.localStorage.setItem(KEY, JSON.stringify(remaining));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
