import { readSoundDefinition, type SoundDefinition } from "../audio/soundDefinition";
import { readNormalStrength, readPickupAppearance } from "./bundledImages";
import type { BundledImageEntry } from "./bundledImages";
import { readAttachmentGrip } from "./actorAttachments";

export const IMAGE_FILES = ["diffuse", "normal", "depth", "surface", "emissive"] as const;
export type ImageFile = typeof IMAGE_FILES[number];
export type BuiltinImageFields = Omit<BundledImageEntry, "rev" | "hasNormal" | "hasDepth" | "files">;
export type BuiltinImage = BuiltinImageFields & BuiltinRevision & {
  files: Partial<Record<ImageFile, string>> & { diffuse: string };
};
export type BuiltinSound = SoundDefinition & BuiltinRevision & { files: { sound: string } };
export interface BuiltinRevision { rev: number; publishedAt: string }
export interface BuiltinAsset extends BuiltinRevision { files: Record<string, string> }
export const BUILTIN_KINDS = ["textures", "images", "sounds", "props", "actors"] as const;
export type BuiltinKind = typeof BUILTIN_KINDS[number];
export const builtinKey = (kind: BuiltinKind, id: string) => kind === "textures" ? id : `${kind.slice(0, -1)}:${id}`;
export const isAssetId = (id: string) => /^[a-z0-9][a-z0-9_-]*$/.test(id) && !Object.hasOwn(Object.prototype, id);
export const isRevision = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
export const record = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;

export const assetFilePath = (kind: BuiltinKind, id: string, rev: number, role: string, hash: string, ext: string) =>
  `builtin/${kind.slice(0, -1)}/${id}/r${rev}/${role}-${hash}.${ext}`;
export const assetFileHash = (path: string) => /-([0-9a-f]{64})\.[a-z0-9]+$/.exec(path)?.[1];

export function readAssetFiles(kind: BuiltinKind, id: string, maxRev: number, raw: unknown, roles: readonly string[], ext: string) {
  const files = record(raw);
  if (!files) return;
  const clean: Record<string, string> = {};
  for (const role of roles) {
    const path = files[role];
    if (path === undefined) continue;
    if (typeof path !== "string") return;
    const rev = Number(path.split("/")[3]?.slice(1));
    const hash = assetFileHash(path);
    if (!hash || !isRevision(rev) || rev > maxRev || path !== assetFilePath(kind, id, rev, role, hash, ext)) return;
    clean[role] = path;
  }
  return clean;
}

export function readBuiltinImage(id: string, raw: unknown, stamp: BuiltinRevision): BuiltinImage | undefined {
  const m = record(raw);
  if (!m) return;
  const { type, world, name, width, height, surface, purpose } = m;
  if (type !== "decal" && type !== "item" && type !== "sky" && type !== "portrait") return;
  const files = readAssetFiles("images", id, stamp.rev, m.files, IMAGE_FILES, "png");
  if (!files?.diffuse || (type === "item" && (!files.depth || !files.normal))) return;
  if ((world !== "fantasy" && world !== "scifi") || typeof name !== "string" ||
      typeof width !== "number" || !Number.isSafeInteger(width) || width < 1 ||
      typeof height !== "number" || !Number.isSafeInteger(height) || height < 1) return;
  const grip = readAttachmentGrip(m.grip);
  return {
    ...stamp, type, world, name, width, height, files: { ...files, diffuse: files.diffuse },
    ...(grip && { grip }),
    ...(type === "portrait" && (purpose === "portrait" || purpose === "loading" || purpose === "room") ? { purpose } : {}),
    ...(type === "decal" && (surface === "wall" || surface === "floor" || surface === "ceiling") ? { surface } : {}),
    ...(type === "item" ? { pickup: readPickupAppearance(record(m.pickup)) } : {}),
    ...(type === "decal" && readNormalStrength(m.normalStrength) !== undefined ? { normalStrength: readNormalStrength(m.normalStrength) } : {}),
    normalAuto: m.normalAuto === true, depthAuto: m.depthAuto === true, aiDepth: m.aiDepth === true,
    ...(m.normalNone === true ? { normalNone: true } : {}), ...(m.depthNone === true ? { depthNone: true } : {}),
  };
}

export function readBuiltinSound(id: string, raw: unknown, stamp: BuiltinRevision): BuiltinSound | undefined {
  const fields = readSoundDefinition(raw);
  if (!fields) return;
  const files = readAssetFiles("sounds", id, stamp.rev, record(raw)?.files, ["sound"], fields.format);
  if (files?.sound) return { ...fields, ...stamp, files: { sound: files.sound } };
}
