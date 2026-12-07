import { assetWorld } from "../game/worlds";
import { BUILTIN_MAPS, type BuiltinMap } from "../game/builtinTextureIndex";
import { CODE_TEXTURE_SETS, type TextureSetPaths } from "../render/textureSets";
import { t } from "../i18n";
import { builtinBaseline, builtinLedger } from "./builtinTextureState";
import { hasAlpha, splitSurface } from "./imageTools";
import { emptyMaps, type MapSlot, type TextureDraft, type DraftTextureKind } from "./textureDrafts";

export const builtinKinds = (paths: TextureSetPaths): DraftTextureKind[] =>
  [paths.kind].flat().filter(kind => kind !== "door" && kind !== "window");

export async function fetchTextureBlob(url?: string) {
  if (!url) return undefined;
  const res = await fetch(url);
  if (!res.ok) throw new Error(t("assetManager.err.fetch", { url }));
  return res.blob();
}

export async function createBuiltinDraft(id: string, restore = false): Promise<TextureDraft> {
  const { paths, entry, revision, tuning } = builtinBaseline(id);
  const { kind, label, pixelArt, smooth, accent, grateLevels } = paths;
  const { hash: baseHash, changedAt: baseChangedAt } = builtinLedger[id];
  const draft: TextureDraft = {
    uuid: "builtin:" + id, world: assetWorld(id), baseRev: revision, updated: Date.now(),
    builtin: { id, baseHash, baseChangedAt, fields: { kind, label, pixelArt, smooth, accent, grateLevels }, restore },
    name: label, kinds: builtinKinds(paths), pixelArt, smooth, tuning, perches: restore ? undefined : entry?.perches,
    transparency: { source: "alpha", colorKey: "#ff00ff" }, diffuseAlpha: false, maps: emptyMaps(),
  };
  if (restore) return draft;
  const get = (role: BuiltinMap) => fetchTextureBlob(!entry || entry.files[role] ? paths[role] : undefined);
  const blobs = Object.fromEntries(await Promise.all(BUILTIN_MAPS.map(async role => [role, await get(role)])));
  const slot = (blob?: Blob): MapSlot => blob ? { mode: "uploaded", blob } : { mode: "none" };
  const { diffuse, normal, depth, surface, emissive, glow } = blobs;
  const split = surface ? await splitSurface(surface) : undefined;
  if (surface && split) draft.builtin!.surface = { blob: surface, ...split };
  draft.maps = {
    diffuse: slot(diffuse), normal: slot(normal), depth: slot(depth), emissive: slot(emissive), glow: slot(glow),
    gloss: slot(split?.gloss), metal: slot(split?.metal),
  };
  draft.diffuseAlpha = !!diffuse && await hasAlpha(diffuse);
  return draft;
}

export function builtinDraftView(draft: TextureDraft) {
  return draft.builtin?.restore ? CODE_TEXTURE_SETS[draft.builtin.id] : undefined;
}
