// Local drafts of shared textures: a new texture, or the changes to a published
// one. They live in IndexedDB (they hold Blobs) until they are published or
// discarded; this module is the in-memory store over that.

import { useSyncExternalStore } from "react";
import type { WorldId } from "../game/worlds";
import type { PerchSpec } from "../game/perches";
import { createDraftStore } from "./draftStore";
import { draftDatabase } from "./idb";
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

const store = createDraftStore<TextureDraft>({ db: draftDatabase("drafts"), keyOf: draft => draft.uuid, sort: (a, b) => a.updated - b.updated });
let loaded = false;
export const subscribeDrafts = store.subscribe;
export const getDrafts = store.get;
export const useDrafts = () => useSyncExternalStore(subscribeDrafts, getDrafts);
export const draftById = (id: string) => getDrafts().find(d => draftId(d) === id);
export const draftCounts = (list: readonly TextureDraft[] = getDrafts()) => {
  const added = list.filter(d => d.baseRev === 0 && !d.builtin).length;
  return { added, changed: list.length - added };
};

// loads the saved drafts once; with an unreadable store drafts are kept for this page only
export const draftsReady: Promise<void> = store.load().catch(() => {}).then(() => { loaded = true; });
export const draftsLoaded = () => loaded;

// Replaces (or adds) a draft. When the browser can't store it the old state is
// put back and the error is thrown (a StorageFullError for a quota failure).
export async function saveDraft(next: TextureDraft): Promise<void> {
  await store.save({ ...next, updated: Date.now() });
}

export async function newDraft(world: WorldId, name: string, options?: { uuid: string; kinds: DraftTextureKind[] }): Promise<TextureDraft> {
  const draft: TextureDraft = {
    uuid: options?.uuid ?? crypto.randomUUID(), world, name, kinds: options?.kinds ?? ["wall", "floor", "ceiling"], pixelArt: true, smooth: true,
    transparency: defaultTransparency(), diffuseAlpha: false, maps: emptyMaps(), baseRev: 0, updated: Date.now(),
  };
  await saveDraft(draft);
  return draft;
}

// (`strict`: a failed delete is thrown, the draft put back)
export async function discardDraft(uuid: string, strict = false): Promise<void> {
  try { await store.discard(uuid); }
  catch (error) { if (strict) throw error; }
}
