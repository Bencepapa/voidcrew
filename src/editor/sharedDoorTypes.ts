import { assetIsRetired, subscribeAssetRetirements } from "./assetRetirements";
import { useSyncExternalStore } from "react";
import { isDoorTypeId, readDoorType, type DoorType } from "../game/doorTypes";
import { MODEL_FILE, MODEL_MIME } from "../game/propModel";
import { readModelBytes } from "../render/viewport/propModelAsset";
import { dropDraftModel } from "./propModelStore";
import { bundledDefinitions } from "../game/sharedBuiltins";
import { definitionIdOk } from "../game/sharedContent";
import { assetInWorld, type WorldId } from "../game/worlds";
import { TEXTURE_SETS } from "../render/textureSets";
import { loadHeightGrid } from "../render/reliefMesh";
import { t } from "../i18n";
import { sharedConfigured, sharedToken } from "./sharedAuth";
import { loadDefinitions, publishDefinition } from "./sharedDefinitions";
import { definitionRevisionOf, mergeDefinitionHeads, withDefinitionHead, type DefinitionHead } from "./sharedDefinitionRevisions";
import { textureStatus } from "./textureLibrary";
import { isPropTexture } from "./textureDrafts";

export interface DoorDraft { id: string; world: WorldId; definition: DoorType }

const storageKey = "voidcrew:door-drafts";
function readDrafts(): DoorDraft[] {
  try {
    const rows = JSON.parse(localStorage.getItem(storageKey) ?? "[]") as DoorDraft[];
    return rows.flatMap(row => {
      const definition = readDoorType(row?.definition);
      return definition && (row.world === "scifi" || row.world === "fantasy") &&
        typeof row.id === "string" && isDoorTypeId(row.id) && row.id.startsWith(row.world + "_")
        ? [{ id: row.id, world: row.world, definition }] : [];
    });
  } catch { return []; }
}

let drafts = readDrafts();
let catalog: readonly DoorDraft[] = [];
const installed = new Map<WorldId, Map<string, DefinitionHead<DoorType>>>();
const knownRevision = (world: WorldId) => (id: string) => installed.get(world)?.get(id)?.rev ?? 0;
const loads = new Map<WorldId, number>();
const listeners = new Set<() => void>();
const changeListeners = new Set<(ids: ReadonlySet<string>) => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const emit = () => { for (const listener of listeners) listener(); };
export const getDoorDrafts = () => drafts;
export const useDoorDrafts = () => useSyncExternalStore(subscribe, getDoorDrafts);
export const getDoorCatalog = () => catalog;
export const useDoorCatalog = () => useSyncExternalStore(subscribe, () => catalog);
/** The published type as this browser shows and plays it: its local draft laid over it. (A new draft is on no map yet: undefined.) */
export function doorType(id: string | undefined): DoorType | undefined {
  const published = id ? catalog.find(entry => entry.id === id)?.definition : undefined;
  return published && (drafts.find(draft => draft.id === id)?.definition ?? published);
}
export function onSharedDoorsChanged(listener: (ids: ReadonlySet<string>) => void) {
  changeListeners.add(listener);
  return () => { changeListeners.delete(listener); };
}

// (the name is only shown in the editor)
const effect = (definition: DoorType | undefined) => JSON.stringify(definition && { ...definition, name: "" });
function saveDrafts(id: string, next: DoorDraft[]) {
  localStorage.setItem(storageKey, JSON.stringify(next));
  const before = effect(doorType(id));
  drafts = next;
  emit();
  if (effect(doorType(id)) !== before) for (const listener of changeListeners) listener(new Set([id]));
}
export function saveDoorDraft(draft: DoorDraft) {
  saveDrafts(draft.id, drafts.some(row => row.id === draft.id) ? drafts.map(row => row.id === draft.id ? draft : row) : [...drafts, draft]);
}
export function discardDoorDraft(id: string) {
  const model = drafts.find(row => row.id === id)?.definition.model;
  saveDrafts(id, drafts.filter(row => row.id !== id));
  if (model) void dropDraftModel(model);
}
export function createDoorDraft(world: WorldId) {
  const fantasy = world === "fantasy";
  const draft: DoorDraft = {
    id: `${world}_door_${crypto.randomUUID()}`, world,
    definition: {
      name: "", leaf: fantasy ? "fantasygate1" : "door1", frame: fantasy ? "fantasydoorframe1" : "doorframe1",
      motion: fantasy ? "rise" : "slide", hinge: "left", swingTo: "front", angle: 90,
    },
  };
  saveDoorDraft(draft);
  return draft;
}

export function doorTextureOptions(world: WorldId) {
  return Object.entries(TEXTURE_SETS).filter(([id, paths]) =>
    id !== "sky" && assetInWorld(id, world) && textureStatus(id) !== "new" &&
    !(id.startsWith(world + "_shared_") && isPropTexture([paths.kind].flat())) &&
    [paths.kind].flat().some(kind => kind === "door" || kind === "wall" || kind === "propFace"));
}

function install(world: WorldId, next: Map<string, DefinitionHead<DoorType>>) {
  next = new Map([...next].filter(([id]) => !assetIsRetired({ kind: "door", world, id })));
  const before = installed.get(world) ?? new Map();
  installed.set(world, next);
  const ids = new Set([...before.keys(), ...next.keys()]);
  const changed = new Set([...ids].filter(id => before.get(id) !== next.get(id)));
  if (!changed.size) return;
  catalog = [...installed].flatMap(([world, rows]) => [...rows].map(([id, { definition }]) => ({ id, world, definition })));
  emit();
  for (const listener of changeListeners) listener(changed);
}

const usableDoor = (raw: unknown) => {
  const definition = readDoorType(raw);
  return definition?.name.trim() ? definition : undefined;
};

// The door types `npm run pull:shared` put into the release; the store's newer ones replace them by id.
// (a model is named by its file in the revision's folder: the installed definition holds the whole address)
const readSharedDoor = (raw: unknown, base: string) => {
  const head = withDefinitionHead(usableDoor)(raw, base);
  if (head?.definition.model) head.definition = { ...head.definition, model: base + MODEL_FILE };
  return head;
};

function bundledDoors(world: WorldId) {
  return new Map(Object.entries(bundledDefinitions.door).flatMap(([id, { definition, rev }]) => {
    const door = definitionIdOk(world, "door", id) ? usableDoor(definition) : undefined;
    return door ? [[id, { definition: door, rev }] as const] : [];
  }));
}

export function installBundledDoors() {
  for (const world of ["scifi", "fantasy"] as const) {
    const rows = bundledDoors(world);
    if (rows.size) install(world, rows);
  }
}

export async function loadSharedDoors(world: WorldId, init?: RequestInit) {
  if (!sharedConfigured) return;
  const version = (loads.get(world) ?? 0) + 1;
  loads.set(world, version);
  const next = await loadDefinitions(world, "door", readSharedDoor, init, undefined, knownRevision(world));
  if (!init?.signal?.aborted && loads.get(world) === version) install(world, mergeDefinitionHeads(installed.get(world), next));
}

// Just these door types (asset ids of one world), by their own folders: what a map references, for a guest.
export async function loadSharedDoorsById(world: WorldId, ids: ReadonlySet<string>, init?: RequestInit) {
  if (!sharedConfigured || !ids.size) return;
  const next = await loadDefinitions(world, "door", readSharedDoor, init, ids, knownRevision(world));
  if (!init?.signal?.aborted) install(world, mergeDefinitionHeads(installed.get(world), next));
}

subscribeAssetRetirements(() => {
  for (const [world, entries] of installed) install(world, entries);
});

/** Whether a relief frame's picture and depth map are both cut through in the middle: where the leaf is seen. */
export async function frameHasOpening(id: string): Promise<boolean> {
  const frame = (TEXTURE_SETS as Record<string, { depth: string; diffuse: string } | undefined>)[id];
  if (!frame) return false;
  const maps = await Promise.all([loadHeightGrid(frame.depth), loadHeightGrid(frame.diffuse)]);
  return maps.every(map => map.solid?.[Math.floor(map.height / 2) * map.width + Math.floor(map.width / 2)] === 0);
}

export async function publishDoor(draft: DoorDraft) {
  const definition = readDoorType(draft.definition);
  if (!definition?.name.trim()) throw new Error(t("assetManager.doorType.needName"));
  const textures = new Map(doorTextureOptions(draft.world));
  if (!textures.has(definition.leaf) || !textures.has(definition.frame)) throw new Error(t("assetManager.doorType.needTextures"));
  if (!sharedToken()) throw new Error(t("assetManager.err.signInFirst"));
  // (the relief frame is only the fallback of a model one)
  if (!definition.model && !await frameHasOpening(definition.frame)) {
    throw new Error(t("assetManager.doorType.needOpening"));
  }
  definition.name = definition.name.trim();
  // (each revision carries its own copy of the model, also when only the definition changed)
  const files = definition.model
    ? [{ name: MODEL_FILE, blob: new Blob([await readModelBytes(definition.model)], { type: MODEL_MIME }) }] : [];
  const base = await publishDefinition(draft.world, "door", draft.id,
    definition.model ? { ...definition, model: MODEL_FILE } : definition, files);
  if (definition.model) definition.model = base + MODEL_FILE;
  loads.set(draft.world, (loads.get(draft.world) ?? 0) + 1);
  install(draft.world, mergeDefinitionHeads(installed.get(draft.world),
    new Map([[draft.id, { definition, rev: definitionRevisionOf(base) }]])));
  discardDoorDraft(draft.id);
}
