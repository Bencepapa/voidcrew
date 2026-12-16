import { readRoomCaptureHeight, type RoomCaptureHeight } from "./roomCaptureHeight";

// The render values a map can carry (MapFile.render): the viewer's debug
// sliders that belong to a deck's look rather than to the testing session.
// Opening a map applies them over the viewer's defaults; the map inspector's
// controls edit them (undoable, saved with the map). Kept free of React and
// three.js so the map format can use it.

export const RENDER_NUMBER_KEYS = [
  "roughness",
  "metalness",
  "normalStrength",
  "aoIntensity",
  "aoDirect",
  "aoRadius",
  "wallHeight",
  "ambientIntensity",
  "mapLightIntensity",
  // the headlamp's strength
  "pointLightIntensity",
  "probeReflectionStrength",
  "probeReflectionDensity",
  "fov",
  "fisheye",
  "moveDurationMs",
  "eyeHeight",
  "cameraPullback",
  // where the distance fog starts to thicken and where it is fully thick (cells from the camera; 0: automatic, from the
  // view distance - see fogRange)
  "fogStart",
  "fogEnd",
  // the baked light bounced round corners (see lightGrid.ts bounceLight)
  "lightBounce",
  "accentRatio",
  // the sky's light on the cells under an open ceiling (strength; compass
  // degrees it comes from; degrees above the horizon)
  "skyLightIntensity",
  "skyDomeIntensity",
  "skyLightAzimuth",
  "skyLightElevation",
  // the sun's shafts and the dust in them (see sunBeams.ts), each a factor: 1 as made
  "sunBeamStrength",
  "sunDustDensity",
  "sunDustSize",
  "sunDustOpacity",
  "sunBeamSwirl",
  "glowStrength",
  "glowThreshold",
  "godRays",
  "reliefLevels",
  "reliefMinIsland",
  "displacementScale",
  // the floors' own relief depth and normal strength (0: as the walls')
  "floorReliefDepth",
  "floorNormalStrength",
] as const;

export type RenderNumberKey = (typeof RENDER_NUMBER_KEYS)[number];

export const MAP_RENDER_LIMITS = {
  probeReflectionStrength: { min: 0, max: 1 },
  probeReflectionDensity: { min: 1, max: 3 },
  fov: { min: 40, max: 100 },
  fisheye: { min: 0, max: 8 },
  moveDurationMs: { min: 0, max: 2000 },
  eyeHeight: { min: 0.1, max: 0.9 },
  cameraPullback: { min: 0, max: 0.49 },
} as const;
const numberLimits: Partial<Record<RenderNumberKey, { min: number; max: number }>> = MAP_RENDER_LIMITS;

// how the relief geometry is made: stepped from a few distinct height
// levels (machinery, panels), or a smooth height field with slopes
// (stone, hedges, trees)
export type ReliefMode = "steps" | "smooth";
export type WallProfile = "flat" | "convex" | "concave" | "relief";
export type Horizon = "fog" | "sky";

export const SMOKE_STYLES = ["noise", "painted", "animated", "squares", "turnedSquares", "paintedFew", "paintedFewAnimated"] as const;
export type SmokeStyle = (typeof SMOKE_STYLES)[number];

export interface RenderLook extends Partial<Record<RenderNumberKey, number>> {
  wallProfile?: WallProfile;
  reliefMode?: ReliefMode;
  // the sky light's colour ("#rrggbb")
  skyLightColor?: string;
  // what the distance fades to ("#rrggbb"; none: black)
  fogColor?: string;
  horizon?: Horizon;
  // the headlamp is on (a dark dungeon: the party carries a light)
  headlamp?: boolean;
  // the headlamp's colour ("#rrggbb"; none: the warm white default)
  headlampColor?: string;
  // the portable light needs a source from the light slot (default off: the headlamp is free)
  lightNeedsSource?: boolean;
  // the view bobs a little while the party stands still
  bobEnabled?: boolean;
  // the sun's shafts are drawn
  sunBeams?: boolean;
  probeReflections?: boolean;
  roomCaptureHeight?: RoomCaptureHeight;
  // absent on older maps: the glow strength decides whether bloom is drawn
  bloom?: boolean;
  smokeStyle?: SmokeStyle;
  smokeWalls?: boolean;
  smokeProps?: boolean;
  smokeActors?: boolean;
}

const RENDER_BOOLEAN_KEYS = ["headlamp", "lightNeedsSource", "bobEnabled", "sunBeams", "probeReflections", "bloom", "smokeWalls", "smokeProps", "smokeActors"] as const;
const RENDER_COLOR_KEYS = ["headlampColor", "skyLightColor", "fogColor"] as const;

// every key of a render block
export const RENDER_KEYS = [
  ...RENDER_NUMBER_KEYS,
  ...RENDER_BOOLEAN_KEYS,
  ...RENDER_COLOR_KEYS,
  "wallProfile", "reliefMode", "smokeStyle", "roomCaptureHeight", "horizon",
] as const;

const PROFILES: WallProfile[] = ["flat", "convex", "concave", "relief"];
const MODES: ReliefMode[] = ["steps", "smooth"];

// a file's render block, cleaned: only known keys with sane values
export function cleanRenderLook(raw: unknown): RenderLook | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: RenderLook = {};
  for (const key of RENDER_NUMBER_KEYS) {
    const value = src[key];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    const limits = numberLimits[key];
    const bounded = limits ? Math.max(limits.min, Math.min(limits.max, value)) : value;
    out[key] = key === "probeReflectionDensity" ? Math.round(bounded) : bounded;
  }
  for (const key of RENDER_BOOLEAN_KEYS) {
    const value = src[key];
    if (typeof value === "boolean") out[key] = value;
  }
  for (const key of RENDER_COLOR_KEYS) {
    const value = src[key];
    if (typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value)) out[key] = value;
  }
  if (PROFILES.includes(src.wallProfile as WallProfile)) out.wallProfile = src.wallProfile as WallProfile;
  if (MODES.includes(src.reliefMode as ReliefMode)) out.reliefMode = src.reliefMode as ReliefMode;
  if (src.horizon === "fog" || src.horizon === "sky") out.horizon = src.horizon;
  if (SMOKE_STYLES.includes(src.smokeStyle as SmokeStyle)) out.smokeStyle = src.smokeStyle as SmokeStyle;
  const captureHeight = readRoomCaptureHeight(src.roomCaptureHeight);
  if (captureHeight !== undefined) out.roomCaptureHeight = captureHeight;
  return Object.keys(out).length ? out : undefined;
}

export function mapHorizon({ render, hasOpenSky }: { render?: RenderLook; hasOpenSky?: boolean }): Horizon {
  return render?.horizon ?? (hasOpenSky ? "sky" : "fog");
}

// Older maps used the glow slider as the switch. Resolve this when rendering so edits to the slider still
// take effect on maps without an explicit switch, including when undo removes the switch.
export function mapGlowStrength({ bloom, glowStrength = 0 }: Pick<RenderLook, "bloom" | "glowStrength">): number {
  return (bloom ?? (glowStrength > 0)) ? glowStrength : 0;
}

// a map's render block after the viewer's settings changed from `before` to `after`: only the keys that changed are
// touched, and one set back to the default leaves the block (undefined when nothing is left)
export function editRender(render: RenderLook | undefined, before: object, after: object, defaults: object): RenderLook | undefined {
  const b = before as Record<string, unknown>;
  const a = after as Record<string, unknown>;
  const d = defaults as Record<string, unknown>;
  const out: Record<string, unknown> = { ...render };
  for (const key of RENDER_KEYS) {
    if (a[key] === b[key]) continue;
    if (a[key] === d[key]) delete out[key];
    else out[key] = a[key];
  }
  return cleanRenderLook(out);
}

// the settings to apply when the open map's render block changes (an edit, undo, redo, clear)
export function renderChanges(before: RenderLook | undefined, after: RenderLook | undefined, defaults: object): RenderLook {
  const d = renderDefaults(defaults);
  const out: Record<string, unknown> = {};
  for (const key of RENDER_KEYS) {
    if (before?.[key] !== after?.[key]) out[key] = after?.[key] ?? d[key];
  }
  return out as RenderLook;
}

// the viewer's defaults for the render keys (what a map without a render
// block - or without some of them - gets)
export function renderDefaults(defaults: object): RenderLook {
  return cleanRenderLook(Object.fromEntries(RENDER_KEYS.map((k) => [k, (defaults as Record<string, unknown>)[k]]))) ?? {};
}
