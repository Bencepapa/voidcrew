// Configuration for the portable light sources (pure: no React, DOM or storage).
// The Asset Manager edits one record for all four sources, kept as a local
// draft (editor/lightSourceSettings.ts) and published to the shared store. The
// live values are normalized here and pushed into the module-level state that
// lightSource.ts reads through getActiveLightSettings().
//
// Defaults are the original hand-tuned values, so an untouched store behaves
// exactly as before.

import { WISP_COLOR } from "./wisp";
import type { LightKind } from "./lightSource";

export interface LightSourceSettings {
  // fraction of the map's point light intensity (1 = 100%)
  brightness: number;
  // cells (metres)
  range: number;
  // "#rrggbb"
  color: string;
  burnMinutes: number;
  // multiplier of the original flicker/pulse and movement (1 = 100%)
  flicker: number;
}

export type LightSettings = Record<LightKind, LightSourceSettings>;

export const LIGHT_KINDS: readonly LightKind[] = ["torch", "lantern", "spell", "wisp"];

export const LIGHT_LIMITS = {
  brightness: { min: 0, max: 2 },
  range: { min: 1, max: 20 },
  burnMinutes: { min: 0.1, max: 120 },
  flicker: { min: 0, max: 2 },
} as const;

export const DEFAULT_LIGHT_SETTINGS: LightSettings = {
  torch: { brightness: 1, range: 8, color: "#ff8a3a", burnMinutes: 5, flicker: 1 },
  lantern: { brightness: 0.6, range: 5, color: "#ffd76a", burnMinutes: 10, flicker: 1 },
  spell: { brightness: 0.8, range: 7, color: "#b7a8ff", burnMinutes: 2, flicker: 1 },
  wisp: { brightness: 0.2, range: 3, color: WISP_COLOR, burnMinutes: 8, flicker: 1 },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const readNumber = (value: unknown, fallback: number, limit: { min: number; max: number }) =>
  typeof value === "number" && Number.isFinite(value) ? clamp(value, limit.min, limit.max) : fallback;

const colorPattern = /^#[0-9a-fA-F]{6}$/;

const readColor = (value: unknown, fallback: string) =>
  typeof value === "string" && colorPattern.test(value) ? value.toLowerCase() : fallback;

/** One source's settings: missing or invalid fields fall back to the default and the rest are clamped. */
export function normalizeLightSource(kind: LightKind, raw: unknown): LightSourceSettings {
  const source = isRecord(raw) ? raw : {};
  const fallback = DEFAULT_LIGHT_SETTINGS[kind];
  return {
    brightness: readNumber(source.brightness, fallback.brightness, LIGHT_LIMITS.brightness),
    range: readNumber(source.range, fallback.range, LIGHT_LIMITS.range),
    color: readColor(source.color, fallback.color),
    burnMinutes: readNumber(source.burnMinutes, fallback.burnMinutes, LIGHT_LIMITS.burnMinutes),
    flicker: readNumber(source.flicker, fallback.flicker, LIGHT_LIMITS.flicker),
  };
}

/** A complete, validated settings record from anything stored or received. */
export function normalizeLightSettings(raw: unknown): LightSettings {
  const source = isRecord(raw) ? raw : {};
  return {
    torch: normalizeLightSource("torch", source.torch),
    lantern: normalizeLightSource("lantern", source.lantern),
    spell: normalizeLightSource("spell", source.spell),
    wisp: normalizeLightSource("wisp", source.wisp),
  };
}

/** The definition of a shared light record; undefined when it is not an object at all. */
export function readLightSettingsDefinition(raw: unknown): LightSettings | undefined {
  return isRecord(raw) ? normalizeLightSettings(raw) : undefined;
}

/** The light settings inside a shared revision's meta.json. */
export function readSharedLightMeta(meta: unknown): LightSettings | undefined {
  if (!isRecord(meta) || meta.type !== "light") return undefined;
  return readLightSettingsDefinition(meta.definition);
}

export function sharedLightMeta(rev: number, settings: unknown, publishedAt?: string) {
  return {
    v: 1,
    type: "light" as const,
    rev,
    definition: normalizeLightSettings(settings),
    ...(publishedAt ? { publishedAt } : {}),
  };
}

export function lightSettingsEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(normalizeLightSettings(a)) === JSON.stringify(normalizeLightSettings(b));
}

/** The values in force: a local draft wins over the published record, else the defaults. */
export function overlayLightSettings(draft: unknown, shared: unknown): LightSettings {
  return normalizeLightSettings(draft ?? shared);
}

export function patchLightSource(settings: unknown, kind: LightKind, patch: Partial<LightSourceSettings>): LightSettings {
  const base = normalizeLightSettings(settings);
  return normalizeLightSettings({ ...base, [kind]: { ...base[kind], ...patch } });
}

export function resetLightSource(settings: unknown, kind: LightKind): LightSettings {
  const base = normalizeLightSettings(settings);
  return { ...base, [kind]: normalizeLightSource(kind, DEFAULT_LIGHT_SETTINGS[kind]) };
}

export function isLightSourceDefault(settings: unknown, kind: LightKind): boolean {
  const source = normalizeLightSettings(settings)[kind];
  const fallback = DEFAULT_LIGHT_SETTINGS[kind];
  return source.brightness === fallback.brightness && source.range === fallback.range
    && source.color === fallback.color && source.burnMinutes === fallback.burnMinutes
    && source.flicker === fallback.flicker;
}

// ---- the live values read by lightSource.ts and its HUD ----

let active: LightSettings = normalizeLightSettings(DEFAULT_LIGHT_SETTINGS);
let version = 0;
const listeners = new Set<() => void>();

/** Replaces the live settings (validated and clamped). */
export function setActiveLightSettings(next: unknown): void {
  const settings = normalizeLightSettings(next);
  if (lightSettingsEqual(settings, active)) return;
  active = settings;
  version++;
  for (const listener of listeners) listener();
}

export const getActiveLightSettings = (): LightSettings => active;
export const subscribeLightSettings = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const lightSettingsVersion = (): number => version;
