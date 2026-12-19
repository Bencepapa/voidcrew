import { attachmentAssetRefs as propAttachmentAssetRefs, readPropAttachments, type PropAttachment } from "./propAttachments";
export { propAttachmentAssetRefs };
import { readPerches } from "./perches";
import type { PropPart, PropType, PropView } from "./props";
import { record } from "./builtinMediaIndex";
import { isFloorOperableModel, readFloorOperableAppearance, type FloorOperableAppearance } from "./floorOperableAppearance";
import { isSwitchModel, readSwitchSounds, type SwitchSounds } from "./switchSounds";
import { isSharedImageId } from "./mapSharedRefs";
import { leverSkinTextures, readLeverSkin, type LeverSkin } from "./leverSkin";
import { readSwitchSprite, supportsSwitchSprite, type SwitchSprite } from "./switchSprite";

const views = ["front", "side", "top"] as const;
const faces = ["front", "back", "right", "left", "top"] as const;
const look = ["size", "elevation", "relief", "smoothRelief", "normal", "shadow", "noShadow", "blocks", "wall"] as const;
const textureKeys = ["texture", "textureB", "side", "top", "views", "door", "inside"] as const;
type TextureKey = typeof textureKeys[number];
type Views = Extract<PropType, { kind: "views" }>;
export type PropAppearance = Partial<Pick<PropType, "name" | "perches" | typeof look[number]> &
  Record<TextureKey, string> & Pick<Views, "parts" | "px"> & { attachments: PropAttachment[]; floorAppearance: FloorOperableAppearance; sounds: SwitchSounds; leverSkin: LeverSkin; switchSprite: SwitchSprite }>;

export function propAppearanceTextures(kind: PropType["kind"]): readonly TextureKey[] {
  switch (kind) {
    case "box": return ["side", "top"];
    case "views": return ["views"];
    case "cabin": return ["door", "inside", "views"];
    case "prism": return ["texture", "textureB"];
    case "panel": case "cross": case "billboard": case "pillar": case "roof": case "chamfer": case "fence":
      return ["texture"];
    default: return [];
  }
}

export const optionalPropTexture = (kind: PropType["kind"], key: TextureKey) =>
  key === "textureB" || kind === "pillar" || kind === "roof" || kind === "chamfer" || kind === "fence";

export const propAppearanceSized = (kind: PropType["kind"]) =>
  kind === "box" || kind === "views" || kind === "cabin" || kind === "panel" ||
  kind === "billboard" || kind === "cross" || kind === "prism";

const appearanceKeys = (prop: PropType) => {
  const { kind, ...type } = prop;
  return [
    "name" as const, "perches" as const, ...propAppearanceTextures(kind),
    ...(propAppearanceSized(kind) ? look : []),
    ...(kind === "views" ? ["parts", "px"] as const : []),
    ...(kind === "billboard" ? ["attachments"] as const : []),
    ...("model" in type && type.model && isFloorOperableModel(type.model) ? ["floorAppearance"] as const : []),
    ...("model" in type && type.model === "lever" ? ["leverSkin"] as const : []),
    ...(supportsSwitchSprite(prop) ? ["switchSprite"] as const : []),
    ...("model" in type && type.model && isSwitchModel(type.model) ? ["sounds"] as const : []),
  ];
};

const finite = (raw: unknown): raw is number => typeof raw === "number" && Number.isFinite(raw);
const tuple = (raw: unknown, length: number, valid: (n: unknown) => boolean): raw is number[] =>
  Array.isArray(raw) && raw.length === length && raw.every(valid);
const positive = (n: unknown) => finite(n) && n > 0;
const pixel = (n: unknown) => positive(n) && Number.isSafeInteger(n);

function box(raw: unknown) {
  const row = record(raw);
  if (!row || !tuple(row.min, 3, finite) || !tuple(row.max, 3, finite)) return;
  return { min: row.min as PropPart["min"], max: row.max as PropPart["max"] };
}

function part(raw: unknown): PropPart | undefined {
  const row = record(raw), bounds = box(raw);
  if (!row || !bounds || (row.shape !== undefined && row.shape !== "box" && row.shape !== "cylinder")) return;
  const src = record(row.src);
  if (row.src !== undefined && !src) return;
  const source: Partial<Record<PropView, NonNullable<ReturnType<typeof box>>>> = {};
  for (const view of views) {
    if (src?.[view] === undefined) continue;
    const rect = box(src[view]);
    if (!rect) return;
    source[view] = rect;
  }
  if (row.off !== undefined && (!Array.isArray(row.off) || !row.off.every(face => faces.includes(face)))) return;
  return {
    ...bounds,
    ...(row.shape !== undefined && { shape: row.shape }),
    ...(src && { src: source }),
    ...(row.off !== undefined && { off: row.off as PropPart["off"] }),
  };
}

export function readPropAppearance(raw: unknown): PropAppearance | undefined {
  const row = record(raw);
  if (!row) return;
  const result: PropAppearance = {};
  if (row.name !== undefined) {
    if (typeof row.name !== "string" || row.name.length > 100) return;
    result.name = row.name;
  }
  for (const key of textureKeys) {
    const id = row[key];
    if (id === undefined) continue;
    if (typeof id !== "string" || !/^[a-z0-9_-]+$/i.test(id)) return;
    result[key] = id;
  }
  for (const key of ["elevation", "relief", "smoothRelief", "normal", "shadow"] as const) {
    const value = row[key];
    if (value === undefined) continue;
    if (!finite(value) || (key !== "elevation" && value < 0) || (key === "shadow" && value > 1)) return;
    result[key] = value;
  }
  for (const key of ["blocks", "wall", "noShadow"] as const) {
    if (row[key] === undefined) continue;
    if (typeof row[key] !== "boolean") return;
    result[key] = row[key];
  }
  if (row.size !== undefined) {
    if (!tuple(row.size, 3, positive)) return;
    result.size = row.size as PropType["size"];
  }
  if (row.parts !== undefined) {
    if (!Array.isArray(row.parts) || !row.parts.length || row.parts.length > 256) return;
    const parts = row.parts.map(part);
    if (!parts.every(p => p !== undefined)) return;
    result.parts = parts;
  }
  if (row.px !== undefined) {
    const px = record(row.px);
    if (!px || !views.every(view => tuple(px[view], 2, pixel))) return;
    result.px = Object.fromEntries(views.map(view => [view, px[view]])) as Views["px"];
  }
  const attachments = readPropAttachments(row.attachments);
  if (attachments !== undefined) result.attachments = attachments;
  const perches = readPerches(row.perches, "prop");
  if (perches !== undefined) result.perches = perches;
  const floorAppearance = readFloorOperableAppearance(row.floorAppearance);
  if (floorAppearance) result.floorAppearance = floorAppearance;
  const leverSkin = readLeverSkin(row.leverSkin);
  if (leverSkin) result.leverSkin = leverSkin;
  const switchSprite = readSwitchSprite(row.switchSprite);
  if (switchSprite) result.switchSprite = switchSprite;
  const sounds = readSwitchSounds(row.sounds);
  if (sounds) result.sounds = sounds;
  return result;
}

export function propAppearance(type: PropType): PropAppearance {
  return project(type, type);
}

function project(type: PropType, raw: object): PropAppearance {
  const source = raw as Record<string, unknown>;
  return Object.fromEntries(appearanceKeys(type).flatMap(key => source[key] === undefined ? [] : [[key, source[key]]]));
}

export function applyPropAppearance(type: PropType, appearance: PropAppearance): PropType | undefined {
  const fields = project(type, appearance);
  // Older overrides predate perch metadata. An explicit empty list clears it.
  const perches = readPerches(fields.perches, type.kind === "billboard" ? "billboard" : "model");
  if (perches !== undefined) fields.perches = perches;
  else if (type.perches !== undefined) fields.perches = type.perches;
  else delete fields.perches;
  if (propAppearanceSized(type.kind) && !fields.size || type.kind === "views" && !fields.parts ||
      propAppearanceTextures(type.kind).some(key => !optionalPropTexture(type.kind, key) && !fields[key])) return;
  const result = { ...type } as Record<string, unknown>;
  for (const key of appearanceKeys(type)) delete result[key];
  return { ...result, ...fields } as PropType;
}

export function propAppearanceTextureIds(type: PropType): string[] {
  switch (type.kind) {
    case "operable": {
      if (type.model === "lever") return leverSkinTextures(type.leverSkin);
      const id = type.floorAppearance?.texture;
      return id && !isSharedImageId(id) ? [id] : [];
    }
    case "box": return [type.side, type.top];
    case "views": return views.map(view => type.views + "_" + view);
    case "cabin": return [type.door, type.inside, type.views + "_side", type.views + "_top"];
    case "prism": return [type.texture, ...(type.textureB ? [type.textureB] : [])];
    case "billboard": return [type.texture, ...propAttachmentAssetRefs(type.attachments)
      .filter(ref => ref.kind === "texture").map(ref => ref.id)].filter(Boolean);
    default: return "texture" in type && type.texture ? [type.texture] : [];
  }
}
