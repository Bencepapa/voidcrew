import { assetIsRetired, subscribeAssetRetirements } from "./assetRetirements";
// The texture registry as the Assets window sees it: the built-in sets,
// the published shared textures (a baseline from the store), and the
// local drafts laid over them. Everything ends up in TEXTURE_SETS, so the
// palettes, the preview room and the game read one table.

import { useSyncExternalStore } from "react";
import { CODE_TEXTURE_SETS, TEXTURE_SETS, type TextureSetPaths } from "../render/textureSets";
import { bundledTextures } from "../game/sharedBuiltins";
import { bundledTextureFiles } from "../game/bundleFiles";
import { worldOfAssetId } from "../game/mapSharedRefs";
import { builtinBaseline, codeTextureTuning, isCodeTexture, subscribeBuiltinTextures } from "./builtinTextureState";
import { createBuiltinDraft, fetchTextureBlob } from "./builtinTextureDraft";
import { t } from "../i18n";
import type { GameMap, PropSpec } from "../game/types";
import { floorOperableTexture, PROP_TYPES } from "../game/props";
import { propAppearanceTextureIds } from "../game/builtinPropAppearance";
import { readPerches, type PerchSpec } from "../game/perches";
import type { WorldId } from "../game/worlds";
import { sharedTexturesChanged } from "../render/sharedTextureEvents";
import { setSharedTuning, textureTuning, type TextureTuning } from "../render/textureTuning";
import { autoRecipe, generateAutoMaps } from "./autoMaps";
import { upgradeCacheKey } from "./derivedCache";
import { noteInitialSceneProgress } from "./initialSceneWait";
import { sceneTextureKeys, textureChanges } from "./textureChanges";
import { createSharedTextureUpgradeBatch } from "./sharedTextureUpgradeBatch";
import { idb } from "./idb";
import { applyTransparency, composeSurface, decode, encode, hasAlpha, splitSurface, type Transparency } from "./imageTools";
import { draftById, draftId, draftsReady, getDrafts, saveDraft, subscribeDrafts, type SharedMapKey, type MapMode, type MapSlot, type DraftTextureKind, type TextureDraft } from "./textureDrafts";

const registry = TEXTURE_SETS as Record<string, TextureSetPaths>;
const flat = { normal: `${import.meta.env.BASE_URL}textures/flat/normal.png`, depth: `${import.meta.env.BASE_URL}textures/flat/depth.png` };

// what a published revision says about itself (meta.json)
export interface SharedMeta {
  v: 1;
  type: "texture";
  name: string;
  kinds: DraftTextureKind[];
  pixelArt: boolean;
  rev: number;
  transparency: Transparency;
  maps: Record<SharedMapKey, MapMode>;
  gen?: { normal?: typeof autoRecipe; depth?: typeof autoRecipe };
  // relief built smooth (see TextureSetFiles.smooth)
  smooth?: boolean;
  // the texture's own look tuning (normal strength, relief depth, roughness, metalness)
  tuning?: TextureTuning;
  perches?: PerchSpec[];
}
export interface SharedInfo {
  id: string;
  world: WorldId;
  uuid: string;
  rev: number;
  // an old flat <uuid>-name.png: floor + wall, flat normal and depth, not editable
  legacy: boolean;
  meta?: SharedMeta;
  // public URL of the folder holding this revision's files (with a trailing slash)
  base: string;
  // public URL of the legacy file
  file?: string;
}

const infos = new Map<string, SharedInfo>();
const baselines = new Map<string, TextureSetPaths>();
const bundledBaselines = new Map(Object.keys(bundledTextures).map(id => [id, registry[id]]));

// ---- change notification (the palettes and the Assets window follow it) ----

let version = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
let sceneKeys = new Map<string, { build: string; look: string }>();
const bump = () => {
  version++;
  for (const l of listeners) l();
  // the game builds its scene from the table once: tell it when a shared texture's files (not just its name) changed
  const next = sceneTextureKeys(registry, id => id.includes("_shared_") || isCodeTexture(id), textureTuning);
  const { build, look } = textureChanges(sceneKeys, next);
  sceneKeys = next;
  if (build.length || look.length) sharedTexturesChanged(build, look);
};
export const useTextureVersion = () => useSyncExternalStore(subscribe, () => version);

// ---- what a texture is ----

export const sharedInfo = (id: string) => infos.get(id);
function bundledInfo(id: string): SharedInfo | undefined {
  const entry = bundledTextures[id];
  if (!entry || !registry[id]) return;
  const files = bundledTextureFiles(entry.files);
  const world = worldOfAssetId(id);
  return {
    id, world, uuid: id.slice(world.length + "_shared_".length), rev: entry.rev, legacy: false,
    base: `${import.meta.env.BASE_URL}textures/${id}/`,
    meta: {
      v: 1, type: "texture", rev: entry.rev, name: entry.label, kinds: entry.kinds, pixelArt: entry.pixelArt,
      smooth: entry.smooth, tuning: entry.tuning, perches: readPerches(entry.perches, "texture"),
      transparency: { source: "alpha", colorKey: "#ff00ff" },
      maps: {
        diffuse: "uploaded", normal: files.normal ? "uploaded" : "none", depth: files.depth ? "uploaded" : "none",
        gloss: files.surface ? "uploaded" : "none", metal: files.surface ? "uploaded" : "none", emissive: files.emissive ? "uploaded" : "none",
      },
    },
  };
}
export const editableSharedInfo = (id: string) => sharedInfo(id) ?? bundledInfo(id);
export type TextureStatus = "builtin" | "legacy" | "shared" | "new" | "changed";
export function textureStatus(id: string): TextureStatus {
  const draft = draftById(id);
  if (draft) return draft.baseRev === 0 && !draft.builtin ? "new" : "changed";
  const info = infos.get(id);
  if (info) return info.legacy ? "legacy" : "shared";
  if (bundledInfo(id)) return "shared";
  return "builtin";
}
export const isEditable = (id: string) => isCodeTexture(id) || ["shared", "new", "changed"].includes(textureStatus(id));

// the Auto channels a texture has (a draft's, or the published meta's)
export function autoChannels(id: string): ("normal" | "depth")[] {
  const draft = draftById(id);
  const modes = draft ? { normal: draft.maps.normal.mode, depth: draft.maps.depth.mode } : infos.get(id)?.meta?.maps;
  return (["normal", "depth"] as const).filter(k => modes?.[k] === "auto");
}

// ---- deriving: transparency and Auto maps from a diffuse ----

export interface Derived { diffuse?: Blob; normal?: Blob; depth?: Blob }
const memo = new WeakMap<Blob, Map<string, Promise<Derived>>>();

export function derive(raw: Blob, transparency: Transparency, auto: { normal: boolean; depth: boolean }, cacheKey?: string): Promise<Derived> {
  const sig = [transparency.source, transparency.colorKey, auto.normal || auto.depth ? "a" : "-"].join(":");
  let byBlob = memo.get(raw);
  if (!byBlob) memo.set(raw, byBlob = new Map());
  let found = byBlob.get(sig);
  if (!found) {
    found = (async () => {
      const processed = await applyTransparency(raw, transparency);
      const out: Derived = { diffuse: processed ?? undefined };
      if (auto.normal || auto.depth) {
        const key = cacheKey ? `${cacheKey}:${transparency.source}:${transparency.colorKey}:g${autoRecipe.version}` : undefined;
        let cached = key ? await idb.get<{ normal: Blob; depth: Blob }>("auto", key).catch(() => undefined) : undefined;
        if (!cached) {
          const maps = await generateAutoMaps(await decode(processed ?? raw));
          cached = { normal: await encode(maps.normal), depth: await encode(maps.depth) };
          if (key) void idb.put("auto", cached, key).catch(() => {});
        }
        out.normal = cached.normal;
        out.depth = cached.depth;
      }
      return out;
    })();
    byBlob.set(sig, found);
    found.catch(() => byBlob!.delete(sig));
  }
  return found;
}

// ---- object URLs of draft blobs ----

const urlOf = new WeakMap<Blob, string>();
const owned = new Map<string, Set<string>>();
function urlFor(uuid: string, blob: Blob): string {
  let url = urlOf.get(blob);
  if (!url) { url = URL.createObjectURL(blob); urlOf.set(blob, url); }
  let set = owned.get(uuid);
  if (!set) owned.set(uuid, set = new Set());
  set.add(url);
  return url;
}
function release(uuid: string) {
  const urls = owned.get(uuid);
  owned.delete(uuid);
  // (a little later: a preview may still be reading them)
  if (urls) setTimeout(() => urls.forEach(u => URL.revokeObjectURL(u)), 15000);
}

const ids = new WeakMap<Blob, number>();
let nextId = 1;
const blobId = (b?: Blob) => b ? (ids.get(b) ?? (ids.set(b, nextId), nextId++)) : 0;
const surfaces = new Map<string, Promise<Blob>>();
export function surfaceOf(gloss?: Blob, metal?: Blob): Promise<Blob> {
  const key = blobId(gloss) + ":" + blobId(metal);
  let found = surfaces.get(key);
  if (!found) { found = composeSurface(gloss, metal); surfaces.set(key, found); found.catch(() => surfaces.delete(key)); }
  return found;
}

// the blob a slot really provides (uploaded and present)
export const uploaded = (slot?: MapSlot) => slot?.mode === "uploaded" ? slot.blob : undefined;

// ---- drafts over the registry ----

const label = (name: string) => name.trim() || t("assetManager.untitled");

export async function draftTextureBlobs(d: TextureDraft) {
  const raw = uploaded(d.maps.diffuse);
  if (!raw) throw new Error(t("assetManager.err.needDiffuse", { name: label(d.name) }));
  const autoOf = (k: "normal" | "depth") => d.maps[k].mode === "auto";
  const derived = await derive(raw, d.transparency, { normal: autoOf("normal"), depth: autoOf("depth") });
  const pick = (k: "normal" | "depth") => uploaded(d.maps[k]) ?? (autoOf(k) ? derived[k] : undefined);
  const gloss = uploaded(d.maps.gloss), metal = uploaded(d.maps.metal), emissive = uploaded(d.maps.emissive);
  const original = d.builtin?.surface;
  const surface = original && original.gloss === gloss && original.metal === metal ? original.blob
    : gloss || metal ? await surfaceOf(gloss, metal) : undefined;
  const normal = pick("normal"), depth = pick("depth");
  const glow = uploaded(d.maps.glow);
  return { diffuse: derived.diffuse ?? raw, ...(normal && { normal }), ...(depth && { depth }),
    ...(surface && { surface }), ...(emissive && { emissive }), ...(glow && { glow }) };
}

async function draftPaths(d: TextureDraft): Promise<TextureSetPaths | null> {
  if (!uploaded(d.maps.diffuse)) return null;
  const files = await draftTextureBlobs(d);
  const path = (key: keyof typeof files) => files[key] ? urlFor(d.uuid, files[key]!) : undefined;
  return {
    ...d.builtin?.fields,
    kind: d.builtin?.fields.kind ?? d.kinds, label: label(d.name), pixelArt: d.pixelArt, smooth: !!d.smooth,
    diffuse: urlFor(d.uuid, files.diffuse), normal: path("normal") ?? flat.normal, depth: path("depth") ?? flat.depth,
    surface: path("surface"), emissive: path("emissive"), glow: path("glow"),
  };
}

function restore(id: string) {
  const builtin = isCodeTexture(id) ? builtinBaseline(id) : undefined;
  const bundled = bundledBaselines.get(id);
  const retired = bundled && assetIsRetired({ kind: "texture", world: worldOfAssetId(id), id });
  const base = builtin?.paths ?? baselines.get(id) ?? (retired ? undefined : bundled);
  const tuning = builtin ? builtin.tuning : infos.has(id) ? infos.get(id)?.meta?.tuning : base ? bundledTextures[id]?.tuning : undefined;
  setSharedTuning(id, tuning);
  if (base) registry[id] = base; else delete registry[id];
}

function refreshBuiltins() {
  for (const id of Object.keys(CODE_TEXTURE_SETS)) if (!draftById(id)) restore(id);
  bump();
}
subscribeBuiltinTextures(refreshBuiltins);
refreshBuiltins();

const seen = new Map<string, { draft: TextureDraft; id: string }>();
const applying = new Map<string, number>();
const applyingNow = new Set<Promise<void>>();
async function applyDraft(d: TextureDraft) {
  const id = draftId(d);
  const ticket = (applying.get(d.uuid) ?? 0) + 1;
  applying.set(d.uuid, ticket);
  try {
    const restored = d.builtin?.restore;
    const paths = restored ? CODE_TEXTURE_SETS[id] : await draftPaths(d);
    if (applying.get(d.uuid) !== ticket) return;
    setSharedTuning(id, restored ? codeTextureTuning(id) : d.tuning);
    if (paths) registry[id] = paths;
    else if (d.builtin) restore(id);
    else delete registry[id];
  } catch {
    if (applying.get(d.uuid) === ticket) {
      if (d.builtin) restore(id);
      else delete registry[id];
    }
  }
  bump();
}
function syncDrafts() {
  const now = getDrafts();
  const alive = new Set<string>();
  for (const d of now) {
    alive.add(d.uuid);
    const before = seen.get(d.uuid);
    if (before?.draft === d) continue;
    if (before && before.id !== draftId(d)) { restore(before.id); }
    seen.set(d.uuid, { draft: d, id: draftId(d) });
    const work = applyDraft(d).finally(() => { applyingNow.delete(work); });
    applyingNow.add(work);
  }
  for (const [uuid, { id }] of [...seen]) {
    if (alive.has(uuid)) continue;
    seen.delete(uuid);
    applying.set(uuid, (applying.get(uuid) ?? 0) + 1);
    release(uuid);
    restore(id);
    bump();
  }
}
subscribeDrafts(syncDrafts);

// the texture's own name (never its id)
export const catalogLabel = (id: string) => registry[id]?.label ?? draftById(id)?.name ?? "";

// ---- which textures the map being edited uses (a delete asks first) ----

let currentMap: GameMap | undefined;
export const registerMap = (map: GameMap | undefined) => { currentMap = map; };
export const mapUses = (id: string): boolean => !!currentMap && mapUsesTexture(currentMap, id);
export function propUsesTexture(spec: PropSpec, id: string): boolean {
  const type = PROP_TYPES[spec.prop];
  return spec.texture === id || spec.fence?.top === id || spec.fence?.deco?.texture === id ||
    floorOperableTexture(spec) === id || (!!type && propAppearanceTextureIds(type).includes(id));
}
export const mapPropsUseTexture = (m: GameMap, id: string): boolean => !!m.props?.some(spec => propUsesTexture(spec, id));
// does this map use the texture (its defaults, painted floors / walls / ceilings, riser faces)?
export function mapUsesTexture(m: GameMap, id: string): boolean {
  if (m.textures && Object.values(m.textures).includes(id)) return true;
  if (mapPropsUseTexture(m, id)) return true;
  if (m.doors?.some(spec => spec.leafTexture === id || spec.frameTexture === id)) return true;
  if (m.faceLevels?.some(face => face.texture === id)) return true;
  for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) {
    if (m.floorAt?.(x, y) === id || m.wallTextureAt?.(x, y) === id || m.ceilingTextureAt?.(x, y) === id) return true;
    if (m.faceTextureAt && (["N", "E", "S", "W"] as const).some((d) => m.faceTextureAt!(x, y, d) === id)) return true;
  }
  return false;
}

// An editable copy of an old flat shared PNG: a new draft texture (new id) with that image as its diffuse, whose
// Publish makes a rev-folder texture. Returns the draft's id.
export async function convertLegacy(id: string): Promise<string> {
  const info = infos.get(id);
  if (!info?.legacy || !info.file) throw new Error(t("assetManager.err.notEditable"));
  const res = await fetch(info.file);
  if (!res.ok) throw new Error(t("assetManager.err.fetch", { url: info.file }));
  const blob = await res.blob();
  const draft: TextureDraft = {
    uuid: crypto.randomUUID(), world: info.world, name: registry[id]?.label ?? t("assetManager.untitled"), kinds: ["wall", "floor"], pixelArt: true, smooth: true,
    transparency: { source: (await hasAlpha(blob)) ? "alpha" : "none", colorKey: "#ff00ff" }, diffuseAlpha: await hasAlpha(blob),
    maps: { diffuse: { mode: "uploaded", blob }, normal: { mode: "auto" }, depth: { mode: "auto" }, gloss: { mode: "none" }, metal: { mode: "none" }, emissive: { mode: "none" } },
    baseRev: 0, updated: Date.now(),
  };
  await saveDraft(draft);
  return draftId(draft);
}
// ---- shared textures (published) ----

function fileUrls(info: SharedInfo, bundled = false) {
  const m = info.meta!.maps;
  const files = bundled ? bundledTextureFiles(bundledTextures[info.id].files) : undefined;
  const at = (role: keyof NonNullable<typeof files>) => info.base + (files?.[role] ?? role + ".png");
  return {
    diffuse: at("diffuse"),
    normal: m.normal === "uploaded" ? at("normal") : undefined,
    depth: m.depth === "uploaded" ? at("depth") : undefined,
    surface: m.gloss === "uploaded" || m.metal === "uploaded" ? at("surface") : undefined,
    emissive: m.emissive === "uploaded" ? at("emissive") : undefined,
  };
}

function sharedBaseline(info: SharedInfo): TextureSetPaths {
  if (info.legacy) {
    return { kind: ["floor", "wall"], label: info.file!.split("/").pop()!.slice(37, -4) || t("assetManager.sharedTexture"), diffuse: info.file!, normal: flat.normal, depth: flat.depth, pixelArt: true };
  }
  const meta = info.meta!, f = fileUrls(info);
  return {
    kind: meta.kinds, label: meta.name, pixelArt: meta.pixelArt, diffuse: f.diffuse, ...(meta.smooth ? { smooth: true } : {}),
    normal: f.normal ?? flat.normal, depth: f.depth ?? flat.depth,
    ...(f.surface ? { surface: f.surface } : {}), ...(f.emissive ? { emissive: f.emissive } : {}),
  };
}

// Replaces the shared textures of one world with what the store lists now.
export function setSharedTextures(world: WorldId, list: SharedInfo[]) {
  list = list.filter(({ id, rev }) => rev > (bundledTextures[id]?.rev ?? -1) && !assetIsRetired({ kind: "texture", world, id }));
  const prefix = world + "_shared_";
  const keep = new Set(list.map(i => i.id));
  for (const id of [...infos.keys()]) {
    if (!id.startsWith(prefix) || keep.has(id)) continue;
    infos.delete(id);
    baselines.delete(id);
    upgrades.delete(id);
    if (!draftById(id)) restore(id);
  }
  for (const info of list) {
    infos.set(info.id, info);
    const base = withUpgrade(info, sharedBaseline(info));
    baselines.set(info.id, base);
    if (!draftById(info.id)) { registry[info.id] = base; setSharedTuning(info.id, info.meta?.tuning); }
    trackUpgrade(info);
  }
  bump();
}

export function installSharedTexture(info: SharedInfo) {
  const others = sharedInfos(info.world).filter(row => row.id !== info.id);
  setSharedTextures(info.world, [...others, info]);
}

// the published textures of one world as they are registered now (a publish or a delete patches this list)
export const sharedInfos = (world: WorldId): SharedInfo[] => [...infos.values()].filter(row => row.world === world);

subscribeAssetRetirements(() => {
  for (const world of ["fantasy", "scifi"] as const) {
    for (const id of Object.keys(bundledTextures)) {
      if (assetIsRetired({ kind: "texture", world, id })) {
        delete registry[id];
        setSharedTuning(id, undefined);
      }
    }
    setSharedTextures(world, sharedInfos(world));
  }
});

// ---- the Auto maps and the transparency of a published texture are made on this side ----
//
// Only for a texture that is wanted: one the scene is built from (see wantSharedUrl, called for every
// texture URL the game resolves) or one the Assets window shows. Each costs a download of the full
// diffuse, so the rest of the store stays untouched; what is made is kept in IndexedDB per id + revision.

interface Upgraded { rev: number; diffuse?: string; normal?: string; depth?: string }
const upgrades = new Map<string, Upgraded>();
const wanted = new Set<string>();
const started = new Map<string, number>();
const publishUpgrades = createSharedTextureUpgradeBatch(bump);
// the plain diffuse URL of every texture that needs the step, to the texture's id
const needing = new Map<string, string>();

function upgradeAuto(info: SharedInfo) {
  const meta = info.meta;
  if (info.legacy || !meta) return undefined;
  const auto = { normal: meta.maps.normal === "auto", depth: meta.maps.depth === "auto" };
  return !auto.normal && !auto.depth && meta.transparency.source === "alpha" ? undefined : auto;
}

// (a texture registered again with the same revision keeps what was made from it)
function withUpgrade(info: SharedInfo, base: TextureSetPaths): TextureSetPaths {
  const done = upgrades.get(info.id);
  return done && done.rev === info.rev ? { ...base, ...(done.diffuse ? { diffuse: done.diffuse } : {}), ...(done.normal ? { normal: done.normal } : {}), ...(done.depth ? { depth: done.depth } : {}) } : base;
}

function trackUpgrade(info: SharedInfo) {
  if (!upgradeAuto(info)) return;
  if (upgrades.get(info.id)?.rev !== info.rev) needing.set(fileUrls(info).diffuse, info.id);
  if (wanted.has(info.id)) startUpgrade(info);
}

/** This texture is in use (shown in the scene or the Assets window): make its Auto maps now. */
export function wantSharedTexture(id: string) {
  wanted.add(id);
  const info = infos.get(id);
  if (info) startUpgrade(info);
}

/** The game resolved this texture URL: if it is a shared texture's plain diffuse, the texture is in use. */
export function wantSharedUrl(url: string) {
  const id = needing.get(url);
  if (id) wantSharedTexture(id);
}

/**
 * The textures a scene is about to be built from, in their final form: local drafts laid over the table and the Auto maps
 * made (from IndexedDB after the first time). A scene built before this is built again when they come in.
 */
export async function prepareSharedTextures(ids: Iterable<string>): Promise<void> {
  await draftsReady;
  await Promise.all(applyingNow);
  const waiting = new Set(needing.values());
  let any = false;
  for (const id of ids) if (waiting.has(id) && !draftById(id)) { wantSharedTexture(id); any = true; }
  if (any) await publishUpgrades.idle();
}

function startUpgrade(info: SharedInfo) {
  if (!upgradeAuto(info)) return;
  if (started.get(info.id) === info.rev || upgrades.get(info.id)?.rev === info.rev) return;
  started.set(info.id, info.rev);
  void publishUpgrades(() => upgradeShared(info));
}

async function upgradeShared(info: SharedInfo) {
  const meta = info.meta;
  const auto = upgradeAuto(info);
  if (!meta || !auto) return;
  try {
    const key = upgradeCacheKey({ id: info.id, rev: info.rev, transparency: meta.transparency, auto, recipe: autoRecipe.version });
    let derived = await idb.get<Derived>("auto", key).catch(() => undefined);
    if (!derived) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30_000);
      let raw: Blob;
      try {
        const response = await fetch(fileUrls(info).diffuse, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        raw = await response.blob();
      } finally {
        clearTimeout(timeout);
      }
      derived = await derive(raw, meta.transparency, auto, `${info.id}:r${info.rev}`);
      void idb.put("auto", { diffuse: derived.diffuse, normal: derived.normal, depth: derived.depth }, key).catch(() => {});
    }
    const maps = derived;
    noteInitialSceneProgress();
    return () => {
      const current = infos.get(info.id);
      if (!current || current.rev !== info.rev) return false;
      const url = (b: Blob) => URL.createObjectURL(b);
      upgrades.set(info.id, {
        rev: info.rev,
        ...(maps.diffuse ? { diffuse: url(maps.diffuse) } : {}),
        ...(auto.normal && maps.normal ? { normal: url(maps.normal) } : {}),
        ...(auto.depth && maps.depth ? { depth: url(maps.depth) } : {}),
      });
      needing.delete(fileUrls(current).diffuse);
      const base = withUpgrade(current, sharedBaseline(current));
      baselines.set(info.id, base);
      if (!draftById(info.id)) registry[info.id] = base;
      return true;
    };
  } catch {
    // the plain files stay in place; a later want tries again
    if (started.get(info.id) === info.rev) started.delete(info.id);
  }
}

// A draft of a published texture: its uploaded maps fetched into Blobs. One draft per texture.
const pendingDrafts = new Map<string, Promise<TextureDraft>>();
export function ensureDraft(id: string): Promise<TextureDraft> {
  const existing = draftById(id);
  if (existing && !existing.builtin?.restore) return Promise.resolve(existing);
  let found = pendingDrafts.get(id);
  if (!found) {
    found = (async () => {
      if (isCodeTexture(id)) return createBuiltinDraft(id);
      const info = editableSharedInfo(id);
      if (!info || info.legacy || !info.meta) throw new Error(t("assetManager.err.notEditable"));
      const meta = info.meta, f = fileUrls(info, !infos.has(id));
      const get = async (url?: string) => {
        const blob = await fetchTextureBlob(url);
        return blob && url?.endsWith(".webp") ? encode(await decode(blob)) : blob;
      };
      const [diffuse, normal, depth, surface, emissive] = await Promise.all([get(f.diffuse), get(f.normal), get(f.depth), get(f.surface), get(f.emissive)]);
      const split = surface ? await splitSurface(surface) : undefined;
      const slot = (mode: MapMode, blob?: Blob): MapSlot => mode === "uploaded" && blob ? { mode, blob } : { mode: mode === "uploaded" ? "none" : mode };
      const draft: TextureDraft = {
        uuid: info.uuid, world: info.world, name: meta.name, kinds: [...meta.kinds], pixelArt: meta.pixelArt, smooth: !!meta.smooth, tuning: meta.tuning ? { ...meta.tuning } : undefined,
        perches: meta.perches,
        transparency: { ...meta.transparency }, diffuseAlpha: diffuse ? await hasAlpha(diffuse) : false,
        maps: {
          diffuse: slot("uploaded", diffuse), normal: slot(meta.maps.normal, normal), depth: slot(meta.maps.depth, depth),
          gloss: slot(meta.maps.gloss, split?.gloss), metal: slot(meta.maps.metal, split?.metal), emissive: slot(meta.maps.emissive, emissive),
        },
        baseRev: info.rev, updated: Date.now(),
      };
      await saveDraft(draft);
      return draft;
    })().finally(() => pendingDrafts.delete(id));
    pendingDrafts.set(id, found);
  }
  return found;
}
