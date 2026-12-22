import { builtinMediaDraft, type BuiltinMediaDraft } from "../game/builtinMediaState";
import { IMAGE_FILES } from "../game/builtinMediaIndex";
import { builtinImage, isBuiltinImage } from "../render/builtinImages";
import { publishBuiltinMedia } from "./builtinMediaPublish";
import { builtinUpload } from "./sharedBuiltinIndex";
import { assetIsRetired } from "./assetRetirements";
import { checkAssetPublication } from "./sharedAssetDeletion";
import { useSyncExternalStore } from "react";
import { t } from "../i18n";
import type { WorldId } from "../game/worlds";
import { DEFAULT_PICKUP, type PickupAppearance } from "../game/items";
import { readAttachmentGrip, type AttachmentGrip } from "../game/actorAttachments";
import { readNormalStrength, readPickupAppearance as readPickup } from "../game/bundledImages";
import { sharedImage, isImagePurpose, setSharedImages, type DecalSurfaceKind, type ImagePurpose, type SharedImage, type SharedImageType } from "../render/sharedImages";
import { createDraftStore } from "./draftStore";
import { draftDatabase } from "./idb";
import { decode, encode, isPng, MAX_PNG_BYTES, type Transparency } from "./imageTools";
import { sharedConfigured, sharedToken, sharedUpload } from "./sharedAuth";
import { listSharedObjects, sharedAssetBase } from "./sharedTextures";
import { nameFromUpload } from "./uploadName";
import { fitMapTo, flatMap, normalBlobFromDepth } from "./imageChannelFiles";
import { derive } from "./textureLibrary";
import { canReviseImage, draftFromPublished, imageChannelFlags, imageChannelUrls, readImageChannels } from "./imageDraftLogic";
import { skyIssues } from "../game/skyImage";
import { skyIssueText } from "./skyUpload";

export interface ImageDraft {
  id: string;
  uuid: string;
  world: WorldId;
  type: SharedImageType;
  name: string;
  png: Blob | null;
  surface?: DecalSurfaceKind;
  transparency: Transparency;
  purpose?: ImagePurpose;
  pickup?: PickupAppearance;
  grip?: AttachmentGrip;
  pickupMaps?: { depth?: Blob; normal?: Blob; aiDepth?: boolean };
  channelMaps?: { depth?: Blob; normal?: Blob; surface?: Blob; emissive?: Blob; aiDepth?: boolean; normalOff?: boolean; depthOff?: boolean };
  // made from a published picture and not changed since
  unchanged?: boolean;
  builtin?: BuiltinMediaDraft;
  // a decal's normal map strength (absent: 1)
  normalStrength?: number;
  // Legacy draft fields are read by normalization.
  decalNormal?: Blob;
}

export const imageAssetId = (world: WorldId, type: SharedImageType, uuid: string) => `${world}_${type}_${uuid}`;

const isSurface = (value: unknown): value is DecalSurfaceKind =>
  value === "wall" || value === "floor" || value === "ceiling";
const isTransparencySource = (value: unknown): value is Transparency["source"] =>
  value === "alpha" || value === "colorKey" || value === "none";

// An old draft has no purpose, and an older one may miss a field: normalize both.
function normalizeDraft(value: Partial<ImageDraft>): ImageDraft {
  const type: SharedImageType = value.type === "decal" || value.type === "item" || value.type === "sky" ? value.type : "portrait";
  const world: WorldId = value.world === "scifi" ? "scifi" : "fantasy";
  const uuid = typeof value.uuid === "string" && value.uuid ? value.uuid : crypto.randomUUID();
  const transparency = value.transparency;
  return {
    id: typeof value.id === "string" && value.id ? value.id : imageAssetId(world, type, uuid),
    uuid,
    world,
    type,
    name: typeof value.name === "string" ? value.name : "",
    png: value.png instanceof Blob ? value.png : null,
    surface: isSurface(value.surface) ? value.surface : value.builtin ? undefined : "wall",
    transparency: {
      source: isTransparencySource(transparency?.source) ? transparency.source : "alpha",
      colorKey: typeof transparency?.colorKey === "string" && /^#[0-9a-f]{6}$/i.test(transparency.colorKey) ? transparency.colorKey : "#ff00ff",
    },
    purpose: type === "portrait" && isImagePurpose(value.purpose) ? value.purpose : undefined,
    pickup: type === "item" ? readPickup(value.pickup) : undefined,
    grip: readAttachmentGrip(value.grip),
    channelMaps: readImageChannels(value),
    normalStrength: type === "decal" ? readNormalStrength(value.normalStrength) : undefined,
    builtin: isBuiltinImage(value.id ?? "") ? value.builtin : undefined,
    ...(value.unchanged === true && { unchanged: true }),
  };
}

const store = createDraftStore<ImageDraft>({ db: draftDatabase("imageDrafts"), keyOf: draft => draft.id, read: normalizeDraft });
export const subscribeImageDrafts = store.subscribe;
export const getImageDrafts = store.get;
export const useImageDrafts = () => useSyncExternalStore(subscribeImageDrafts, getImageDrafts);

// (no IndexedDB: drafts stay for this page only)
const loadReady: Promise<void> = store.load().catch(() => {});

export async function imageDrafts(): Promise<ImageDraft[]> {
  await loadReady;
  return [...getImageDrafts()];
}

export async function createImageDraft(world: WorldId, type: SharedImageType, purpose?: ImagePurpose, file?: File): Promise<ImageDraft> {
  const uuid = crypto.randomUUID();
  const draft: ImageDraft = {
    id: imageAssetId(world, type, uuid),
    uuid,
    world,
    type,
    name: "",
    png: null,
    surface: "wall",
    transparency: { source: "alpha", colorKey: "#ff00ff" },
    purpose: type === "portrait" ? (isImagePurpose(purpose) ? purpose : "portrait") : undefined,
    pickup: type === "item" ? { ...DEFAULT_PICKUP } : undefined,
  };
  if (file) Object.assign(draft, await imageDiffuseUpload(draft, file));
  await saveImageDraft(draft);
  return draft;
}

// A draft of a published pickup or decal (its files fetched into Blobs), so that its maps can be edited; Publish then makes
// the next revision of the same asset. One draft per asset: an existing one is returned.
export async function reviseSharedImage(image: SharedImage, restore = false): Promise<ImageDraft> {
  await loadReady;
  const existing = store.byKey(image.id);
  if (existing) return existing;
  const builtin = isBuiltinImage(image.id) ? builtinMediaDraft("images", image.id, restore) : undefined;
  if (!builtin && !canReviseImage(image)) throw new Error(t("assetManager.err.notEditable"));
  const read = async (url?: string) => {
    if (!url) return undefined;
    const response = await fetch(url);
    if (!response.ok) throw new Error(t("assetManager.err.fetch", { url }));
    const blob = await response.blob();
    return await isPng(blob) ? blob : encode(await decode(blob));
  };
  if (restore && builtin) {
    const repo = builtinImage(image.id, true)!;
    const draft: ImageDraft = { ...draftFromPublished(repo, { png: null }), builtin };
    await saveImageDraft(draft);
    return draft;
  }
  const [png, normal, depth, surface, emissive] = await Promise.all([
    read(image.url),
    read(image.normalAuto ? undefined : image.pickup?.normalUrl ?? image.normalUrl),
    read(image.depthAuto ? undefined : image.pickup?.depthUrl ?? image.depthUrl),
    read(image.surfaceUrl), read(image.emissiveUrl),
  ]);
  const draft = { ...draftFromPublished(image, { png: png!, normal, depth, surface, emissive }), builtin, unchanged: true };
  const concurrent = store.byKey(image.id);
  if (concurrent) return concurrent;
  await saveImageDraft(draft);
  return draft;
}

export async function saveImageDraft(draft: ImageDraft): Promise<void> { await store.save(draft); }
export const discardImageDraft = store.discard;

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const imageLimit = (type: SharedImageType) => type === "portrait" || type === "sky" ? 4096 : 512;
const revisions = (entries: { name: string }[]) => entries
  .flatMap(({ name }) => /^r[1-9]\d*$/.test(name) ? [Number(name.slice(1))] : [])
  .filter(Number.isSafeInteger).sort((a, b) => b - a);

// The picture a revision's meta.json describes (undefined: not a usable one).
function imageFromMeta(world: WorldId, type: SharedImageType, uuid: string, base: string, metadata: Record<string, unknown>, rev: number): SharedImage | undefined {
  const { name, width, height, surface, type: savedType, purpose, pickup, hasNormal, hasDepth } = metadata as {
    name?: unknown; width?: unknown; height?: unknown; surface?: unknown; type?: unknown; purpose?: unknown; pickup?: Partial<PickupAppearance>; hasNormal?: unknown; hasDepth?: unknown;
  };
  if (savedType !== type || typeof name !== "string" || typeof width !== "number" || typeof height !== "number" || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)
    || width < 1 || height < 1 || width > imageLimit(type) || height > imageLimit(type)) return undefined;
  const grip = readAttachmentGrip(metadata.grip);
  return {
    id: imageAssetId(world, type, uuid), world, type, name, width, height, rev, url: base + "diffuse.png",
    ...(grip && { grip }),
    ...(type === "portrait" && isImagePurpose(purpose) ? { purpose } : {}),
    surface: type === "decal" && isSurface(surface) ? surface : undefined,
    // (older revisions have no normal file: `hasNormal` says there is one)
    ...imageChannelUrls({ hasNormal, hasDepth }, base),
    ...(metadata.normalNone === true ? { normalNone: true } : {}),
    ...(metadata.depthNone === true ? { depthNone: true } : {}),
    surfaceUrl: type === "decal" && metadata.hasSurface === true ? base + "surface.png" : undefined,
    emissiveUrl: type === "decal" && metadata.hasEmissive === true ? base + "emissive.png" : undefined,
    normalAuto: metadata.normalAuto === true,
    depthAuto: metadata.depthAuto === true,
    aiDepth: metadata.aiDepth === true,
    ...(type === "decal" && readNormalStrength(metadata.normalStrength) !== undefined ? { normalStrength: readNormalStrength(metadata.normalStrength) } : {}),
    pickup: type === "item" ? { ...readPickup(pickup), depthUrl: base + "depth.png", normalUrl: base + "normal.png" } : undefined,
  };
}

async function publishedImage(world: WorldId, type: SharedImageType, uuid: string, init?: RequestInit): Promise<SharedImage | undefined> {
  if (assetIsRetired({ kind: type, world, id: imageAssetId(world, type, uuid) })) return;
  const path = `${world}/${type}/${uuid}`;
  const known = sharedImage(imageAssetId(world, type, uuid))?.rev ?? 0;
  for (const rev of revisions(await listSharedObjects(path, init))) {
    if (rev <= known) break;
    const base = `${sharedAssetBase()}${path}/r${rev}/`;
    const response = await fetch(base + "meta.json", init);
    if (response.status === 400 || response.status === 404) continue;
    if (!response.ok) throw new Error(`Asset metadata: HTTP ${response.status}`);
    const metadata = await response.json().catch(() => null);
    if (!metadata || typeof metadata !== "object") continue;
    const image = imageFromMeta(world, type, uuid, base, metadata, rev);
    if (image) return image;
  }
}

// Registers pictures next to the ones already known (a publish, or an on-demand load): the world's list is not replaced.
function addSharedImages(added: readonly SharedImage[]) {
  for (const world of new Set(added.map(image => image.world))) {
    const mine = added.filter(image => image.world === world);
    setSharedImages(world, mine);
  }
}

const loads = new Map<WorldId, number>();
export async function loadSharedImages(world: WorldId, init?: RequestInit) {
  if (!sharedConfigured) return;
  const version = (loads.get(world) ?? 0) + 1;
  loads.set(world, version);
  const collections = await Promise.all((["portrait", "decal", "item", "sky"] as const).map(async (type) => {
    const entries = await listSharedObjects(`${world}/${type}`, init);
    return Promise.all(entries.filter(e => uuidPattern.test(e.name)).map(e => publishedImage(world, type, e.name, init)));
  }));
  if (!init?.signal?.aborted && loads.get(world) === version) {
    setSharedImages(world, collections.flat().filter((value): value is SharedImage => value !== undefined));
  }
}

// Just these pictures (asset ids): each by its own folder, the store is not listed. What a map references, for a guest;
// adds to what is registered. Returns the ids that exist.
const imageIdPattern = /^(fantasy|scifi)_(decal|item|portrait|sky)_([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;
export async function loadSharedImagesById(ids: readonly string[], init?: RequestInit): Promise<string[]> {
  if (!sharedConfigured || !ids.length) return [];
  const found = (await Promise.all(ids.map(async (id) => {
    const match = imageIdPattern.exec(id);
    return match ? publishedImage(match[1] as WorldId, match[2] as SharedImageType, match[3], init).catch(() => undefined) : undefined;
  }))).filter((value): value is SharedImage => value !== undefined);
  if (init?.signal?.aborted) return [];
  addSharedImages(found);
  return found.map(image => image.id);
}

export async function checkImagePng(file: Blob, name: string, type: SharedImageType) {
  if (file.size > MAX_PNG_BYTES) throw new Error(t("assetManager.err.tooBig", { name, mb: (file.size / 1048576).toFixed(1) }));
  if (!(await isPng(file))) throw new Error(t("assetManager.err.notPng", { name }));
  const limit = imageLimit(type);
  const header = new DataView(await file.slice(16, 24).arrayBuffer());
  if (header.byteLength === 8 && (header.getUint32(0) > limit || header.getUint32(4) > limit)) {
    throw new Error(t("assetManager.image.tooLarge", { limit }));
  }
  const image = await decode(file);
  if (image.width > limit || image.height > limit) throw new Error(t("assetManager.image.tooLarge", { limit }));
  return image;
}

// The maps follow a new diffuse, as a texture's do; one drawn for another shape can't, and is made again (Auto).
async function fitChannelMaps(maps: ImageDraft["channelMaps"], size: { width: number; height: number }): Promise<ImageDraft["channelMaps"]> {
  if (!maps) return;
  const next = { ...maps };
  for (const role of ["normal", "depth", "surface", "emissive"] as const) {
    const map = maps[role];
    if (map) next[role] = await fitMapTo(map, size);
  }
  if (!next.depth) next.aiDepth = false;
  return next;
}

export async function imageDiffuseUpload(draft: ImageDraft, file: File): Promise<Partial<ImageDraft>> {
  const size = await checkImagePng(file, file.name, draft.type);
  return { png: file.slice(0, file.size, "image/png"), name: nameFromUpload(draft.name, file.name, 100), channelMaps: await fitChannelMaps(draft.channelMaps, size) };
}

const normals = new WeakMap<Blob, Promise<Blob>>();
function normalOf(depth: Blob) {
  let normal = normals.get(depth);
  if (!normal) {
    normals.set(depth, normal = normalBlobFromDepth(depth));
    normal.catch(() => normals.delete(depth));
  }
  return normal;
}

export async function resolveImageMaps(png: Blob, transparency: Transparency, depth?: Blob, normal?: Blob) {
  const auto = await derive(png, transparency, { depth: !depth, normal: !normal && !depth });
  return { diffuse: auto.diffuse ?? png, depth: depth ?? auto.depth, normal: normal ?? (depth ? await normalOf(depth) : auto.normal) };
}

const flatMaps = new WeakMap<Blob, Map<string, Promise<Blob>>>();
/** (made once per picture: the scene tells by the Blob whether anything changed) */
function flat(diffuse: Blob, color: string) {
  let made = flatMaps.get(diffuse);
  if (!made) flatMaps.set(diffuse, made = new Map());
  let map = made.get(color);
  if (!map) made.set(color, map = flatMap(diffuse, color));
  return map;
}

/** The files Publish stores for a draft: the diffuse with its transparency applied, every map uploaded or made. */
export async function draftImageFiles(draft: ImageDraft) {
  if (!draft.png) throw new Error(t("assetManager.image.needPng"));
  const channels = readImageChannels(draft);
  const generated = await resolveImageMaps(draft.png, draft.transparency, channels?.depth, channels?.normal);
  if (!generated.depth || !generated.normal) throw new Error(t("assetManager.heightError"));
  // a switched off map: a flat normal (so the game makes none of its own), and for a decal no depth file at all
  // (a pickup's files are always read, so its depth is a flat one)
  if (channels?.normalOff) generated.normal = await flat(generated.diffuse, "#8080ff");
  const depth = !channels?.depthOff ? generated.depth : draft.type === "item" ? await flat(generated.diffuse, "#808080") : undefined;
  return { ...generated, depth, surface: channels?.surface, emissive: channels?.emissive };
}

async function describeImage(draft: ImageDraft) {
  if (!draft.png) throw new Error(t("assetManager.image.needPng"));
  const name = draft.name.trim();
  if (!name) throw new Error(t("assetManager.image.needName"));
  const { type } = draft;
  const purpose = type === "portrait" ? (isImagePurpose(draft.purpose) ? draft.purpose : "portrait") : undefined;
  const { width, height } = await checkImagePng(draft.png, name, type);
  if (type === "sky") { const [problem] = skyIssues(width, height).errors; if (problem) throw new Error(skyIssueText(problem)); }
  const channels = readImageChannels(draft);
  for (const role of IMAGE_FILES) {
    if (role === "diffuse") continue;
    const file = channels?.[role];
    if (!file) continue;
    const map = await checkImagePng(file, name, type);
    if (map.width !== width || map.height !== height) throw new Error(t("assetManager.pickup.mapSize", { width, height }));
  }
  const maps = await draftImageFiles(draft);
  const grip = readAttachmentGrip(draft.grip);
  const meta = {
    type, name, width, height,
    ...(grip && { grip }),
    ...(purpose ? { purpose } : {}),
    ...imageChannelFlags(channels),
    ...(type === "decal" ? { surface: draft.surface, hasSurface: !!maps.surface, hasEmissive: !!maps.emissive, normalStrength: readNormalStrength(draft.normalStrength) } : {}),
    ...(type === "item" ? { pickup: readPickup(draft.pickup) } : {}),
  };
  return { maps, meta };
}

export async function publishImage(draft: ImageDraft) {
  if (!sharedToken()) throw new Error(t("assetManager.err.signInFirst"));
  if (draft.builtin) {
    const accepted = await publishBuiltinMedia("images", draft.id, draft.name, draft.builtin, async () => {
      const { maps, meta } = await describeImage(draft);
      const files = await Promise.all(IMAGE_FILES.flatMap(role => {
        const blob = maps[role];
        return blob ? [builtinUpload(role, blob, "png", "image/png")] : [];
      }));
      return { fields: { ...meta, world: draft.world }, files };
    });
    if (accepted) await discardImageDraft(draft.id);
    return accepted;
  }
  await checkAssetPublication({ kind: draft.type, world: draft.world, id: draft.id });
  const { maps, meta } = await describeImage(draft);
  const path = `${draft.world}/${draft.type}/${draft.uuid}`;
  const rev = (revisions(await listSharedObjects(path))[0] ?? 0) + 1;
  const target = `/storage/v1/object/void-textures/${path}/r${rev}/`;
  await Promise.all(IMAGE_FILES.flatMap(role => maps[role] ? [
    sharedUpload(target + role + ".png", maps[role]!, "image/png"),
  ] : []));
  await sharedUpload(target + "meta.json", JSON.stringify({ ...meta, v: 1, rev }), "application/json");
  await discardImageDraft(draft.id);
  const published = imageFromMeta(draft.world, draft.type, draft.uuid, sharedAssetBase() + `${path}/r${rev}/`, meta, rev);
  if (published) addSharedImages([published]);
  return true;
}
