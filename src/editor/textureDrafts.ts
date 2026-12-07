// Local drafts of shared textures: a new texture, or the changes to a published
// one. They live in IndexedDB (they hold Blobs) until they are published or
// discarded; this module is the in-memory store over that.

import { useSyncExternalStore } from "react";
import type { WorldId } from "../game/worlds";
import type { PerchSpec } from "../game/perches";
import { idb } from "./idb";
import type { TextureTuning } from "../render/textureTuning";
import { defaultTransparency, type Transparency } from "./imageTools";
import type { BuiltinFields } from "../game/builtinTextureIndex";

export type SharedMapKey = "diffuse" | "normal" | "depth" | "gloss" | "metal" | "emissive";
export type MapKey = SharedMapKey | "glow";
export const MAP_KEYS: SharedMapKey[] = ["diffuse", "normal", "depth", "gloss", "metal", "emissive"];
export const BUILTIN_CHANNELS: MapKey[] = [...MAP_KEYS, "glow"];
export type MapMode = "uploaded" | "auto" | "none";
export interface MapSlot { mode: MapMode; blob?: Blob }
export type SurfaceKind = "wall" | "floor" | "ceiling";
export type DraftTextureKind = SurfaceKind | "propFace";

export interface TextureDraft {
  uuid: string;
  world: WorldId;
  name: string;
  kinds: DraftTextureKind[];
  pixelArt: boolean;
  // relief built smooth (slopes): for a continuous depth map; undefined in older drafts = false
  smooth?: boolean;
  // the texture's own look tuning (normal strength, relief depth, roughness, metalness), published with it
  tuning?: TextureTuning;
  perches?: PerchSpec[];
  transparency: Transparency;
  // whether the uploaded diffuse has any alpha < 255 (found when it was chosen)
  diffuseAlpha: boolean;
  maps: Record<SharedMapKey, MapSlot> & { glow?: MapSlot };
  builtin?: {
    id: string;
    baseHash: string;
    baseChangedAt?: string;
    fields: BuiltinFields;
    restore?: boolean;
    surface?: { blob: Blob; gloss: Blob; metal: Blob };
  };
  // the depth is an AI result (Depth Anything V2 Small), for the status label; cleared when the depth is changed any other way
  aiDepth?: boolean;
  // the published revision this edits (0: a new texture)
  baseRev: number;
  updated: number;
}

// the id the texture has in TEXTURE_SETS (and in maps)
export const draftId = (d: Pick<TextureDraft, "world" | "uuid" | "builtin">) => d.builtin?.id ?? d.world + "_shared_" + d.uuid;
export const isPropTexture = (kinds: readonly string[]) => kinds.length === 1 && kinds[0] === "propFace";

export function emptyMaps(): TextureDraft["maps"] {
  return { diffuse: { mode: "uploaded" }, normal: { mode: "auto" }, depth: { mode: "auto" }, gloss: { mode: "none" }, metal: { mode: "none" }, emissive: { mode: "none" } };
}

let drafts: TextureDraft[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => { for (const l of listeners) l(); };
export const subscribeDrafts = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export const getDrafts = () => drafts;
export const useDrafts = () => useSyncExternalStore(subscribeDrafts, getDrafts);
export const draftById = (id: string) => drafts.find(d => draftId(d) === id);
export const draftCounts = (list: TextureDraft[] = drafts) => {
  const added = list.filter(d => d.baseRev === 0 && !d.builtin).length;
  return { added, changed: list.length - added };
};

// loads the saved drafts once; an unreadable store just leaves the list empty
export const draftsReady: Promise<void> = (async () => {
  try {
    const saved = await idb.all<TextureDraft>("drafts");
    const fresh = drafts.filter(d => !saved.some(s => s.uuid === d.uuid));
    drafts = [...saved.sort((a, b) => a.updated - b.updated), ...fresh];
  } catch { /* no IndexedDB: drafts are kept for this page only */ }
  loaded = true;
  emit();
})();
export const draftsLoaded = () => loaded;

// writes are serialised so a quick series of edits lands in order
let chain: Promise<unknown> = Promise.resolve();
function persist(work: () => Promise<unknown>) {
  const next = chain.then(work, work);
  chain = next.catch(() => {});
  return next;
}

// Replaces (or adds) a draft. When the browser can't store it the old state is
// put back and the error is thrown (a StorageFullError for a quota failure).
export async function saveDraft(next: TextureDraft): Promise<void> {
  const previous = drafts.find(d => d.uuid === next.uuid);
  const stamped = { ...next, updated: Date.now() };
  drafts = previous ? drafts.map(d => d.uuid === next.uuid ? stamped : d) : [...drafts, stamped];
  emit();
  try { await persist(() => idb.put("drafts", stamped)); }
  catch (error) {
    drafts = previous ? drafts.map(d => d.uuid === next.uuid ? previous : d) : drafts.filter(d => d.uuid !== next.uuid);
    emit();
    throw error;
  }
}

export async function newDraft(world: WorldId, name: string, options?: { uuid: string; kinds: DraftTextureKind[] }): Promise<TextureDraft> {
  const draft: TextureDraft = {
    uuid: options?.uuid ?? crypto.randomUUID(), world, name, kinds: options?.kinds ?? ["wall", "floor", "ceiling"], pixelArt: true, smooth: true,
    transparency: defaultTransparency(), diffuseAlpha: false, maps: emptyMaps(), baseRev: 0, updated: Date.now(),
  };
  await saveDraft(draft);
  return draft;
}

export async function discardDraft(uuid: string, strict = false): Promise<void> {
  const previous = drafts.find(draft => draft.uuid === uuid);
  drafts = drafts.filter(d => d.uuid !== uuid);
  emit();
  try { await persist(() => idb.del("drafts", uuid)); }
  catch (error) {
    if (!strict) return;
    if (previous && !drafts.some(draft => draft.uuid === uuid)) {
      drafts = [...drafts, previous];
      emit();
    }
    throw error;
  }
}
