import { builtinImages, isBuiltinImage } from "./builtinImages";
import { subscribeBuiltinIndex } from "../game/builtinIndexState";
import { sharedRevisionWins } from "../game/sharedRevision";
import { assetIsRetired, subscribeAssetRetirements } from "../editor/assetRetirements";
import { useSyncExternalStore } from "react";
import type { WorldId } from "../game/worlds";
import { bundledImages } from "../game/sharedBuiltins";
import { bundledImageOf } from "../game/bundledImages";
import { ITEM_TYPES, isSharedPickupId, type PickupAppearance } from "../game/items";
import { pickupValue } from "../game/pickupValue";
import { textureFolder, type TextureSetFiles } from "./textureSets";
import type { AttachmentGrip } from "../game/actorAttachments";

// ("sky": a 2:1 panorama a map can use as its sky, see game/skyImage.ts)
export type SharedImageType = "portrait" | "decal" | "item" | "sky";
export type DecalSurfaceKind = "wall" | "floor" | "ceiling";
// The stored type "portrait" covers every still image; this says which one it is.
// A legacy image without a purpose is a portrait.
export type ImagePurpose = "loading" | "portrait" | "room";
export const IMAGE_PURPOSES: readonly ImagePurpose[] = ["loading", "portrait", "room"];
export const isImagePurpose = (value: unknown): value is ImagePurpose =>
  value === "loading" || value === "portrait" || value === "room";

export interface SharedImage {
  id: string;
  world: WorldId;
  type: SharedImageType;
  name: string;
  width: number;
  height: number;
  surface?: DecalSurfaceKind;
  purpose?: ImagePurpose;
  url: string;
  // a decal's own normal map (absent: the game makes one from the picture's brightness)
  normalUrl?: string;
  // how strongly a decal's normal map bends the light (absent: 1)
  normalStrength?: number;
  depthUrl?: string;
  surfaceUrl?: string;
  emissiveUrl?: string;
  rev?: number;
  normalAuto?: boolean;
  depthAuto?: boolean;
  aiDepth?: boolean;
  // the map was switched off in the editor (the stored normal is flat, a decal then has no depth file)
  normalNone?: boolean;
  depthNone?: boolean;
  grip?: AttachmentGrip;
  pickup?: PickupAppearance & { depthUrl: string; normalUrl: string };
}

const worlds = new Map<WorldId, SharedImage[]>();
const listeners = new Set<() => void>();
const decalListeners = new Set<(ids: ReadonlySet<string>) => void>();
const pickupListeners = new Set<(ids: ReadonlySet<string>) => void>();
const pickupItemType = (image: SharedImage & { pickup: PickupAppearance }) =>
  ({ name: image.name, category: image.pickup.category, value: pickupValue(image.pickup.value, image.pickup.category) });

// (a decal bundled with its own normal map: public/shared-images/<id>.normal.png; a pickup's normal and depth maps likewise)
const bundledImagesList: SharedImage[] = Object.entries(bundledImages).map(([id, entry]) => bundledImageOf(id, entry, import.meta.env.BASE_URL));
// a bundled pickup is an item type from the start: nothing has to be fetched to know it
for (const image of bundledImagesList) if (image.type === "item" && image.pickup && isSharedPickupId(image.id)) ITEM_TYPES[image.id] = pickupItemType(image as SharedImage & { pickup: PickupAppearance });
let codeImages = builtinImages();
let snapshot: readonly SharedImage[] = [...codeImages, ...bundledImagesList];

export const getSharedImages = () => snapshot;
export const sharedImage = (id: string) => snapshot.find((image) => image.id === id);
// The local drafts of pictures laid over the published ones: only the scene reads them (see editor/imageDraftOverlay.ts).
// The catalogue (sharedImage) goes on saying what is published, which the editor, the map checks and the loaders ask.
let overlays: ReadonlyMap<string, SharedImage> = new Map();
/** The picture the scene shows for this id. */
export const sceneImage = (id: string) => overlays.get(id) ?? sharedImage(id);
export function setImageOverlay(id: string, image: SharedImage | undefined) {
  const before = overlays.get(id);
  if (JSON.stringify(before) === JSON.stringify(image)) return;
  const next = new Map(overlays);
  if (image) next.set(id, image); else next.delete(id);
  overlays = next;
  for (const listener of listeners) listener();
  const type = (image ?? before)?.type;
  const changed = new Set([id]);
  if (type === "item") for (const listener of pickupListeners) listener(changed);
  if (type === "decal") for (const listener of decalListeners) listener(changed);
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const useSharedImages = () => useSyncExternalStore(subscribe, getSharedImages);
// (outside React: a sky that waits for its shared picture to be registered)
export const onSharedImagesChanged = subscribe;
// Has the browser fetch pictures (shared image ids) ahead of time, so a loading
// screen shows its picture at once
const preloaded = new Set<string>();
export function preloadSharedImages(ids: readonly string[]) {
  for (const id of ids) {
    const url = sharedImage(id)?.url;
    if (!url || preloaded.has(url) || typeof Image === "undefined") continue;
    preloaded.add(url);
    new Image().src = url;
  }
}
export function pickupTexture(id: string): TextureSetFiles {
  const image = sceneImage(id);
  const fallback = textureFolder(`item_${id}`);
  return image?.pickup
    ? { diffuse: image.url, depth: image.pickup.depthUrl || fallback.depth, normal: image.pickup.normalUrl || fallback.normal, pixelArt: true }
    : fallback;
}

export function onSharedPickupsChanged(listener: (ids: ReadonlySet<string>) => void): () => void {
  pickupListeners.add(listener);
  return () => { pickupListeners.delete(listener); };
}
export function onSharedDecalsChanged(listener: (ids: ReadonlySet<string>) => void): () => void {
  decalListeners.add(listener);
  return () => { decalListeners.delete(listener); };
}

export function setSharedImages(world: WorldId, images: SharedImage[]) {
  const before = snapshot.filter(image => image.world === world);
  const retired = (image: SharedImage) => assetIsRetired({ kind: image.type, world, id: image.id });
  const bundled = bundledImagesList.filter(image => image.world === world && !retired(image));
  const remote = new Map((worlds.get(world) ?? []).filter(image => !retired(image)).map(image => [image.id, image]));
  for (const image of images) {
    if (!isBuiltinImage(image.id) && !retired(image) && sharedRevisionWins(image.rev, remote.get(image.id)?.rev)) remote.set(image.id, image);
  }
  worlds.set(world, [...remote.values()]);
  const rows = new Map(bundled.map(image => [image.id, image]));
  for (const image of remote.values()) {
    if (sharedRevisionWins(image.rev, rows.get(image.id)?.rev)) rows.set(image.id, image);
  }
  const next = [...codeImages.filter(image => image.world === world), ...rows.values()];
  if (JSON.stringify(before) === JSON.stringify(next)) return;
  snapshot = [...snapshot.filter(image => image.world !== world), ...next];
  images = next;
  const pickups = (list: SharedImage[]) => new Map(list.filter(image =>
    image.type === "item" && image.pickup).map(image => [image.id, image]));
  const oldPickups = pickups(before);
  const newPickups = pickups(images);
  const updatedPickups = new Set<string>();
  for (const id of oldPickups.keys()) {
    if (!newPickups.has(id)) { if (isSharedPickupId(id)) delete ITEM_TYPES[id]; updatedPickups.add(id); }
  }
  for (const [id, image] of newPickups) {
    if (!image.pickup) continue;
    if (isSharedPickupId(id)) ITEM_TYPES[id] = pickupItemType(image as SharedImage & { pickup: PickupAppearance });
    if (JSON.stringify(oldPickups.get(id)) !== JSON.stringify(image)) updatedPickups.add(id);
  }
  for (const listener of listeners) listener();
  if (updatedPickups.size) for (const listener of pickupListeners) listener(updatedPickups);
  const oldDecals = new Map(before.filter(i => i.type === "decal").map(i => [i.id, JSON.stringify(i)]));
  const newDecals = new Map(images.filter(i => i.type === "decal").map(i => [i.id, JSON.stringify(i)]));
  const changed = new Set([...oldDecals.keys(), ...newDecals.keys()].filter(id => oldDecals.get(id) !== newDecals.get(id)));
  if (changed.size) for (const listener of decalListeners) listener(changed);
}

subscribeAssetRetirements(() => {
  for (const world of ["fantasy", "scifi"] as const) setSharedImages(world, worlds.get(world) ?? []);
});

subscribeBuiltinIndex(() => {
  codeImages = builtinImages();
  for (const world of ["fantasy", "scifi"] as const) setSharedImages(world, []);
});
