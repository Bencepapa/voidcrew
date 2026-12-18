// Shared pictures bundled by `npm run pull:shared` (public/shared-images/<id>.png|webp), as the game and the script see them.
// Pure (no storage, no network): the script checks the pickup it pulls with readPickupAppearance, the game builds the
// pictures of its catalog with bundledImageOf - a bundled pickup also registers its item type (see render/sharedImages.ts).
//
//   still / decal:  <id>.<ext> [+ <id>.normal.<ext> for a decal that has its own normal map]
//   pickup (item):  <id>.<ext>, <id>.normal.<ext>, <id>.depth.<ext>  (always all three: publishing makes them)
//
// <ext> is png or webp per file (the script picks the smaller lossless one); the catalog entry's `files` says which.

import { DEFAULT_PICKUP, isItemCategory, type PickupAppearance } from "./items";
import { cleanPickupValue } from "./pickupValue";
import { bundleExtOf, readBundleFiles, type BundleFiles } from "./bundleFiles";
import type { SharedImage } from "../render/sharedImages";
import { readAttachmentGrip } from "./actorAttachments";

export const MAX_DECAL_NORMAL = 3;
/** A decal's own normal map strength from a stored value; 1 (the default) and anything unusable are left out. */
export function readNormalStrength(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_DECAL_NORMAL && value !== 1 ? value : undefined;
}

/** What the catalog (sharedBuiltins.json) keeps per bundled picture. */
export type BundledImageEntry = Omit<SharedImage, "id" | "url" | "normalUrl" | "depthUrl" | "surfaceUrl" | "emissiveUrl" | "pickup"> & {
  rev: number;
  hasNormal?: boolean;
  hasDepth?: boolean;
  // the real file names ({ diffuse: "diffuse.webp", normal: "normal.png", ... }, see bundleFiles.ts); none: all png
  files?: BundleFiles;
  // a pickup's look (its maps are files next to the picture)
  pickup?: PickupAppearance;
};

// an inventory icon travels inside the pickup's own data: a small picture only
export const MAX_ICON_URL = 60_000;
const isIconUrl = (value: unknown): value is string =>
  typeof value === "string" && value.length <= MAX_ICON_URL && /^data:image\/(webp|png);base64,/.test(value);

/** A pickup's appearance from a meta.json / catalog value: the same limits the editor publishes with. */
export function readPickupAppearance(value?: Partial<PickupAppearance> | null): PickupAppearance {
  const own = cleanPickupValue(value?.value);
  const grip = readAttachmentGrip(value?.grip);
  return {
    category: isItemCategory(value?.category) ? value.category : DEFAULT_PICKUP.category,
    height: typeof value?.height === "number" && Number.isFinite(value.height) ? Math.max(0.03, Math.min(2, value.height)) : DEFAULT_PICKUP.height,
    glow: typeof value?.glow === "number" && Number.isFinite(value.glow) ? Math.max(0, Math.min(2, value.glow)) : DEFAULT_PICKUP.glow,
    ...(own !== undefined ? { value: own } : {}),
    ...(grip && { grip }),
    ...(isIconUrl(value?.icon) ? { icon: value.icon } : {}),
  };
}

/**
 * The files of a bundled picture, next to each other: `<baseUrl>shared-images/<id>[.normal|.depth].<ext>`, each file's
 * extension from the catalog's `files` (see bundleFiles.ts; no entry = png, the format before WebP was possible).
 */
export function bundledImageFiles(id: string, baseUrl: string, filesValue?: unknown) {
  const stem = `${baseUrl}shared-images/${id}`;
  const files = readBundleFiles(filesValue);
  return {
    diffuse: `${stem}.${bundleExtOf(files.diffuse)}`,
    normal: `${stem}.normal.${bundleExtOf(files.normal)}`,
    depth: `${stem}.depth.${bundleExtOf(files.depth)}`,
    ...(files.surface ? { surface: `${stem}.surface.${bundleExtOf(files.surface)}` } : {}),
    ...(files.emissive ? { emissive: `${stem}.emissive.${bundleExtOf(files.emissive)}` } : {}),
  };
}

/** The picture a catalog entry stands for. */
export function bundledImageOf(id: string, { hasNormal, hasDepth, pickup, files: filesValue, normalStrength, grip: rawGrip, ...entry }: BundledImageEntry, baseUrl: string): SharedImage {
  const files = bundledImageFiles(id, baseUrl, filesValue);
  const grip = readAttachmentGrip(rawGrip);
  return {
    ...entry, id, url: files.diffuse,
    ...(grip && { grip }),
    ...(entry.type === "decal" && readNormalStrength(normalStrength) !== undefined ? { normalStrength: readNormalStrength(normalStrength) } : {}),
    // (a decal bundled with its own normal map)
    ...(hasNormal ? { normalUrl: files.normal } : {}),
    ...(hasDepth ? { depthUrl: files.depth } : {}),
    ...(files.surface ? { surfaceUrl: files.surface } : {}),
    ...(files.emissive ? { emissiveUrl: files.emissive } : {}),
    ...(entry.type === "item" && pickup ? { pickup: { ...readPickupAppearance(pickup), depthUrl: files.depth, normalUrl: files.normal } } : {}),
  };
}
