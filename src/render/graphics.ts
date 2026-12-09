import { isReflectionMode, type ReflectionMode } from "./reflectionMode";
import { isSunBeamMode, type SunBeamMode } from "./sunBeamMode";

// The graphics options a player can lower for a weaker device (debug panel >
// Graphics). They belong to the device, not to a map: the defaults follow the
// screen (a touch screen gets lighter ones), and what's chosen is kept in
// this browser's storage.

export interface Graphics {
  // how many particles (smoke, flames, petals), relative to the full amount
  particleQuality: number;
  // how finely smooth (sloped) walls are built: cells along a panel - 64 is
  // 8192 triangles a wall, 32 is 2048, 16 is 512
  wallDetail: number;
  // the most device pixels drawn per screen pixel (1: sharp enough for pixel
  // art; below 1 the 3D view is drawn smaller and stretched - softer, but
  // the cheapest - while the interface around it stays sharp)
  pixelRatioCap: number;
  // move the particles every this many frames (2: half the work, still smooth)
  particleEvery: number;
  // the farthest the view reaches (cells), whatever the view distance setting
  // asks: the fog closes in nearer and fewer cells are drawn (VIEW_DISTANCE_MAX:
  // no limit)
  viewDistanceCap: number;
  // how far off walls, floors, doors and props keep their detailed mesh: their
  // distant, coarser versions switch in this many times farther than usual
  // (1: as tuned for the fog of a 7-cell view); 0: none built at all - the
  // detailed mesh at every distance (more triangles drawn, less to build)
  lodScale: number;
  // nearer than this many cells, plant groups are drawn plant by plant; farther, as one baked picture each
  // (see vegetationImpostors.ts)
  vegetationImpostorDistance: number;
  // The per-pixel cost (a phone's graphics chip is mostly busy shading
  // pixels): 1/0 - smoothed polygon edges (multisampling: every edge pixel
  // shaded and stored several times over; a new renderer when changed)
  antialias: number;
  // how many real lights light the scene at once (the nearest torches,
  // fires, flashes): every lit pixel works out each of them, near it or not
  // (1..8 - see LIGHT_POOL_SIZE in GameViewport; the lights baked into the
  // light grid are the same price at any number)
  lightPool: number;
  // 1/0 - the walls', floors' and ceilings' normal maps (their fine bumps;
  // the relief keeps its shape without them)
  normalMaps: number;
  // the most decor creatures (ambient NPCs - butterflies) a level spawns on its perches
  ambientCreatures: number;
  reflectionMode: ReflectionMode;
  surfaceSsr: boolean;
  // bloom at all (a map's own bloom is drawn only if this is on; named apart from the map's `bloom`)
  deviceBloom: boolean;
  // how the sun's shafts are drawn (see sunBeams.ts): stacked slices, or a ray march through one box
  sunBeamMode: SunBeamMode;
}

// the view distance setting's top (see viewDistanceCap) - only Ultra goes
// past VIEW_DISTANCE_HIGH, the most the other presets allow
export const VIEW_DISTANCE_MAX = 14;
export const VIEW_DISTANCE_HIGH = 9;

const NUMERIC_GRAPHICS_KEYS: (keyof Omit<Graphics, "reflectionMode" | "surfaceSsr" | "sunBeamMode" | "deviceBloom">)[] = [
  "particleQuality",
  "wallDetail",
  "pixelRatioCap",
  "particleEvery",
  "viewDistanceCap",
  "lodScale",
  "vegetationImpostorDistance",
  "antialias",
  "lightPool",
  "normalMaps",
  "ambientCreatures",
];

// (Ultra is for a strong desktop graphics card: never a device's own default)
// Low and Medium are for phones, which are short of pixel shading: no
// antialiasing, fewer real lights per pixel, Medium's resolution a step
// below 1.5 (on a phone at 1.5 it was the biggest single cost)
export const GRAPHICS_PRESETS: Record<string, Graphics> = {
  Low: { particleQuality: 0.25, wallDetail: 16, pixelRatioCap: 1, particleEvery: 3, viewDistanceCap: 5, lodScale: 1, vegetationImpostorDistance: 2, antialias: 0, lightPool: 2, normalMaps: 0, ambientCreatures: 10, reflectionMode: "off", surfaceSsr: false, sunBeamMode: "raymarch", deviceBloom: false },
  Medium: { particleQuality: 0.5, wallDetail: 32, pixelRatioCap: 1.25, particleEvery: 2, viewDistanceCap: 6, lodScale: 1, vegetationImpostorDistance: 4, antialias: 0, lightPool: 4, normalMaps: 1, ambientCreatures: 30, reflectionMode: "cubemap", surfaceSsr: false, sunBeamMode: "raymarch", deviceBloom: true },
  High: { particleQuality: 1, wallDetail: 64, pixelRatioCap: 1.5, particleEvery: 1, viewDistanceCap: VIEW_DISTANCE_HIGH, lodScale: 1, vegetationImpostorDistance: 6, antialias: 1, lightPool: 8, normalMaps: 1, ambientCreatures: 50, reflectionMode: "hybrid", surfaceSsr: true, sunBeamMode: "raymarch", deviceBloom: true },
  Ultra: { particleQuality: 1, wallDetail: 64, pixelRatioCap: 2, particleEvery: 1, viewDistanceCap: VIEW_DISTANCE_MAX, lodScale: 3, vegetationImpostorDistance: 9, antialias: 1, lightPool: 8, normalMaps: 1, ambientCreatures: 100, reflectionMode: "hybrid", surfaceSsr: true, sunBeamMode: "raymarch", deviceBloom: true },
};

// how far the view reaches: the view distance setting, within the device's cap
export function effectiveViewDistance(s: { viewDistance: number; viewDistanceCap: number }): number {
  return Math.min(s.viewDistance, s.viewDistanceCap);
}

const KEY = "voidcrew.graphics";

// what a device gets until the player chooses: a touch screen medium, else high
export function deviceGraphics(): Graphics {
  const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  return { ...GRAPHICS_PRESETS[touch ? "Medium" : "High"] };
}

export function loadGraphics(): Graphics {
  const base = deviceGraphics();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Graphics> | null;
    if (saved) return resolveSavedGraphics(saved, base);
  } catch {
    // (no storage, or a broken save: the device's own)
  }
  return base;
}

export function resolveSavedGraphics(saved: Partial<Graphics>, defaults: Graphics): Graphics {
  const missing = NUMERIC_GRAPHICS_KEYS.filter(k => typeof saved[k] !== "number");
  // Fill fields added since the save from the matching preset, if there is one.
  const preset = Object.values(GRAPHICS_PRESETS).find(p =>
    NUMERIC_GRAPHICS_KEYS.every(k => missing.includes(k) || p[k] === saved[k]));
  const result = { ...(preset ?? defaults) };
  for (const k of NUMERIC_GRAPHICS_KEYS) {
    const value = saved[k];
    if (typeof value === "number") result[k] = value;
  }
  result.reflectionMode = isReflectionMode(saved.reflectionMode) ? saved.reflectionMode : (preset ?? defaults).reflectionMode;
  result.surfaceSsr = typeof saved.surfaceSsr === "boolean" ? saved.surfaceSsr : (preset?.surfaceSsr ?? false);
  result.deviceBloom = typeof saved.deviceBloom === "boolean" ? saved.deviceBloom : (preset ?? defaults).deviceBloom;
  result.sunBeamMode = isSunBeamMode(saved.sunBeamMode) ? saved.sunBeamMode : "raymarch";
  return result;
}

export function saveGraphics(g: Graphics) {
  try {
    const numeric = Object.fromEntries(NUMERIC_GRAPHICS_KEYS.map(k => [k, g[k]]));
    localStorage.setItem(KEY, JSON.stringify({ ...numeric, reflectionMode: g.reflectionMode, surfaceSsr: g.surfaceSsr, sunBeamMode: g.sunBeamMode, deviceBloom: g.deviceBloom }));
  } catch {
    // (it lasts as long as the page)
  }
}

// the name of the preset these values match, if any
export function presetOf(g: Graphics): string {
  return Object.entries(GRAPHICS_PRESETS).find(([, p]) =>
    p.reflectionMode === g.reflectionMode && p.surfaceSsr === g.surfaceSsr && p.sunBeamMode === g.sunBeamMode && p.deviceBloom === g.deviceBloom &&
    NUMERIC_GRAPHICS_KEYS.every(k => p[k] === g[k]))?.[0] ?? "Custom";
}
