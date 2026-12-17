// Portable light source settings: a local draft (localStorage, like a built-in
// prop's draft) layered over the published record in the shared store:
//
//   common/light/sources/r<rev>/meta.json   { v, type: "light", rev, definition: LightSettings }
//
// JSON only in the existing bucket, so no database schema change is needed.
// The live values are pushed into game/lightSourceConfig.ts. Guests fetch only
// this one folder by its known id (see guestShared.ts) - the store is not listed.

import { useSyncExternalStore } from "react";
import { t } from "../i18n";
import { COMMON_FOLDER, revisionNumbers } from "../game/sharedContent";
import {
  lightSettingsEqual, normalizeLightSettings, overlayLightSettings, patchLightSource,
  readLightSettingsDefinition, readSharedLightMeta, resetLightSource as resetLightSourceValue, setActiveLightSettings,
  sharedLightMeta, type LightSettings, type LightSourceSettings,
} from "../game/lightSourceConfig";
import type { LightKind } from "../game/lightSource";
import { sharedConfigured, sharedToken, sharedUpload } from "./sharedAuth";
import { listSharedObjects, sharedAssetBase } from "./sharedTextures";

const DRAFT_KEY = "voidcrew:light-source-settings-draft";
const SHARED_ID = "sources";
const SHARED_FOLDER = `${COMMON_FOLDER}/light/${SHARED_ID}`;

function readStoredDraft(): LightSettings | undefined {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(DRAFT_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { v?: unknown; settings?: unknown } | null;
    if (!parsed || typeof parsed !== "object" || parsed.v !== 1) return undefined;
    return readLightSettingsDefinition(parsed.settings);
  } catch {
    return undefined;
  }
}

function writeStoredDraft(settings: LightSettings | undefined) {
  try {
    if (typeof localStorage === "undefined") return;
    if (settings) localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, updated: Date.now(), settings: normalizeLightSettings(settings) }));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* storage optional: the draft stays for this page only */
  }
}

let draft: LightSettings | undefined = readStoredDraft();
let shared: LightSettings | undefined;
let sharedRev: number | undefined;
let version = 0;
let started = false;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function applyActive() {
  setActiveLightSettings(overlayLightSettings(draft, shared));
}

function changed() {
  applyActive();
  version++;
  for (const listener of listeners) listener();
}

applyActive();

/** Applies the stored local draft at startup (idempotent). */
export function initLightSourceSettings(): void {
  if (started) return;
  started = true;
  draft = readStoredDraft();
  changed();
}

export const getLightSettingsDraft = (): LightSettings | undefined => draft;
export const getSharedLightSettings = (): LightSettings | undefined => shared;
export const getSharedLightSettingsRevision = (): number | undefined => sharedRev;
export const getEffectiveLightSettings = (): LightSettings => overlayLightSettings(draft, shared);

export function useLightSourceSettingsState() {
  useSyncExternalStore(subscribe, () => version, () => version);
  return {
    draft,
    shared,
    sharedRev,
    effective: overlayLightSettings(draft, shared),
  };
}

export function saveLightSourceSettingsDraft(settings: unknown): void {
  const next = normalizeLightSettings(settings);
  if (draft && lightSettingsEqual(draft, next)) return;
  draft = next;
  writeStoredDraft(draft);
  changed();
}

export function updateLightSource(kind: LightKind, patch: Partial<LightSourceSettings>): void {
  saveLightSourceSettingsDraft(patchLightSource(getEffectiveLightSettings(), kind, patch));
}

/** Restores one source to the code's default values (in the draft; publish to share it). */
export function resetLightSourceSetting(kind: LightKind): void {
  const current = getEffectiveLightSettings();
  const base = overlayLightSettings(undefined, shared);
  const next = resetLightSourceValue(current, kind);
  if (lightSettingsEqual(next, base)) {
    discardLightSourceSettingsDraft();
    return;
  }
  if (!lightSettingsEqual(next, current) || draft) saveLightSourceSettingsDraft(next);
}

export function discardLightSourceSettingsDraft(): void {
  if (!draft) return;
  draft = undefined;
  writeStoredDraft(undefined);
  changed();
}

function setShared(next: LightSettings | undefined, rev: number | undefined) {
  if (lightSettingsEqual(shared, next) && sharedRev === rev) return;
  shared = next ? normalizeLightSettings(next) : undefined;
  sharedRev = next ? rev : undefined;
  changed();
}

/** Reads the published light settings by the one known folder (no store listing, no full download). */
export async function loadSharedLightSettings(init?: RequestInit): Promise<void> {
  if (!sharedConfigured) return;
  const rows = await listSharedObjects(SHARED_FOLDER, init);
  if (init?.signal?.aborted) return;
  for (const rev of revisionNumbers(rows)) {
    const response = await fetch(`${sharedAssetBase()}${SHARED_FOLDER}/r${rev}/meta.json`, init);
    if (init?.signal?.aborted) return;
    if (response.status === 400 || response.status === 404) continue;
    if (!response.ok) throw new Error(`light settings: HTTP ${response.status}`);
    const meta = await response.json().catch(() => null);
    if (init?.signal?.aborted) return;
    const settings = readSharedLightMeta(meta);
    if (!settings) continue;
    setShared(settings, rev);
    return;
  }
  setShared(undefined, undefined);
}

/** Publishes the local draft as the next shared revision and removes it once it is the one published. */
export async function publishLightSourceSettingsDraft(): Promise<number> {
  if (!sharedConfigured) throw new Error(t("assetManager.sharedNotConfigured"));
  if (!sharedToken()) throw new Error(t("assetManager.err.signInFirst"));
  if (!draft) throw new Error(t("assetManager.lights.noDraft"));
  const publishing = draft;
  const rev = (revisionNumbers(await listSharedObjects(SHARED_FOLDER))[0] ?? 0) + 1;
  const definition = normalizeLightSettings(publishing);
  await sharedUpload(`/storage/v1/object/void-textures/${SHARED_FOLDER}/r${rev}/meta.json`,
    JSON.stringify(sharedLightMeta(rev, definition, new Date().toISOString())), "application/json");
  shared = definition;
  sharedRev = rev;
  if (draft && !lightSettingsEqual(draft, publishing)) changed();
  else {
    draft = undefined;
    writeStoredDraft(undefined);
    changed();
  }
  return rev;
}
