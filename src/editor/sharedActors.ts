import { assetIsRetired, subscribeAssetRetirements } from "./assetRetirements";
import { useSyncExternalStore } from "react";
import { ACTOR_TYPES, type ActorType } from "../game/actors";
import { defaultActorView, sheetLayout } from "../game/actorSheets";
import {
  actorDefinitionOf, diffuseFileOf, readActorDefinition as readDefinition, sharedActorSize,
  type ActorDefinition, type DiffuseFile,
} from "../game/sharedActorDefinition";
import type { WorldId } from "../game/worlds";
import { setSharedActorOffsets, type ActorOffsets } from "../render/actorOffsets";
import { bundledDefinitions } from "../game/sharedBuiltins";
import { sharedActorBehaviour } from "../game/neutralActors";
import { bundledActorFolder } from "../game/sharedContent";
import { t } from "../i18n";
import { idb } from "./idb";
import { applyTransparency, decode, encode, isPng, MAX_PNG_BYTES, type Transparency } from "./imageTools";
import { encodeSmallestLossless } from "./losslessImage";
import { SharedHttpError } from "./sharedAuth";
import { sharedConfigured, sharedToken } from "./sharedAuth";
import { loadDefinitions, publishDefinition } from "./sharedDefinitions";
import { definitionRevisionOf, type DefinitionHead } from "./sharedDefinitionRevisions";

export { actorGridValid, diffuseFileOf, MAX_ACTOR_COLUMNS, MAX_ACTOR_ROWS, type DiffuseFile } from "../game/sharedActorDefinition";
type Offset = ActorOffsets["offsets"][number];

export interface ActorDraft extends Omit<ActorDefinition, "hasNormal"> {
  id: string;
  world: WorldId;
  diffuse: Blob | null;
  normal: Blob | null;
  transparency: Transparency;
}

interface PublishedActor extends DefinitionHead<ActorDefinition> {
  base: string;
}

let drafts: ActorDraft[] = [];
let draftLoad: Promise<void> | undefined;
let version = 0;
const catalog = new Map<string, PublishedActor>();
const loads = new Map<WorldId, number>();
const draftListeners = new Set<() => void>();
const listeners = new Set<() => void>();
const changeListeners = new Set<(ids: ReadonlySet<string>, revised: ReadonlySet<string>) => void>();

const subscribeDrafts = (listener: () => void) => {
  draftListeners.add(listener);
  return () => { draftListeners.delete(listener); };
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const emitDrafts = () => { for (const listener of draftListeners) listener(); };
export const getActorDrafts = () => drafts;
export const useActorDrafts = () => useSyncExternalStore(subscribeDrafts, getActorDrafts);
export const useSharedActorVersion = () => useSyncExternalStore(subscribe, () => version);
export function onSharedActorsChanged(listener: (ids: ReadonlySet<string>, revised: ReadonlySet<string>) => void) {
  changeListeners.add(listener);
  return () => { changeListeners.delete(listener); };
}

export function loadActorDrafts(): Promise<void> {
  draftLoad ??= idb.all<ActorDraft>("actorDrafts").then(rows => {
    drafts = rows;
    for (const row of rows) applyDraftSize(row.id);
    emitDrafts();
  }).catch(error => {
    draftLoad = undefined;
    throw error;
  });
  return draftLoad;
}

export async function saveActorDraft(draft: ActorDraft) {
  await loadActorDrafts();
  await idb.put("actorDrafts", draft);
  drafts = [...drafts.filter(row => row.id !== draft.id), draft];
  applyDraftSize(draft.id);
  emitDrafts();
}

export async function discardActorDraft(id: string) {
  await loadActorDrafts();
  await idb.del("actorDrafts", id);
  drafts = drafts.filter(row => row.id !== id);
  applyDraftSize(id);
  emitDrafts();
}

const alpha: Transparency = { source: "alpha", colorKey: "#ff00ff" };
export const defaultActorDirections = (cols: number) => Array.from({ length: 8 }, (_, sector) => defaultActorView(cols, sector));

export async function createActorDraft(world: WorldId) {
  const draft: ActorDraft = {
    id: `${world}_actor_${crypto.randomUUID()}`, world, name: "", width: 0, height: 0, worldHeight: 0.8,
    cols: 5, roles: ["idle", "walk", "walk", "attack", "hit", "die", "wreck"],
    directions: defaultActorDirections(5), offsets: [], diffuse: null, normal: null, transparency: alpha,
  };
  await saveActorDraft(draft);
  return draft;
}

export async function reviseActor(id: string, world: WorldId) {
  await loadActorDrafts();
  const existing = drafts.find(draft => draft.id === id);
  if (existing) return existing;
  const asset = catalog.get(id);
  if (!asset) throw new Error(t("assetManager.npcSheet.loadError"));
  const read = async (file: string) => {
    const response = await fetch(asset.base + file);
    if (!response.ok) throw new Error(t("assetManager.npcSheet.loadError"));
    return response.blob();
  };
  const { hasNormal, ...definition } = asset.definition;
  const [diffuse, normal] = await Promise.all([read(diffuseFileOf(asset.definition)), hasNormal ? read("normal.png") : null]);
  return { ...definition, id, world, diffuse, normal, transparency: alpha } satisfies ActorDraft;
}

let sizing: Promise<unknown> = Promise.resolve();
// The size, flight height or stance set from the Asset Manager's side panel: kept in the NPC's draft (made from the
// published one if there is none).
export function setActorDraftFields(id: string, world: WorldId, patch: Partial<Pick<ActorDraft, "worldHeight" | "elevation" | "neutral" | "wide" | "ambient">>): Promise<void> {
  const next = sizing.catch(() => {}).then(async () => saveActorDraft({ ...await reviseActor(id, world), ...patch }));
  sizing = next;
  return next;
}

export async function importActorSheet(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const webp = String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
  if (file.size > MAX_PNG_BYTES || (!webp && !(await isPng(file)))) throw new Error(t("assetManager.npcSheet.fileError"));
  const pixels = await decode(file);
  if (pixels.width > 2048 || pixels.height > 2048) throw new Error(t("assetManager.npcSheet.fileError"));
  const png = webp || file.type !== "image/png" ? await encode(pixels) : file;
  if (png.size > MAX_PNG_BYTES) throw new Error(t("assetManager.npcSheet.fileError"));
  return { png, width: pixels.width, height: pixels.height };
}

export async function actorDiffuse(draft: Pick<ActorDraft, "diffuse" | "transparency">) {
  if (!draft.diffuse) return null;
  return await applyTransparency(draft.diffuse, draft.transparency) ?? draft.diffuse;
}

export function alignActorFrames(pixels: ImageData, cols: number, rows: number): Offset[] {
  const cellW = pixels.width / cols;
  const cellH = pixels.height / rows;
  return Array.from({ length: cols * rows }, (_, index) => {
    const left = (index % cols) * cellW;
    const top = Math.floor(index / cols) * cellH;
    let minX = cellW;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < cellH; y++) {
      for (let x = 0; x < cellW; x++) {
        if (pixels.data[((top + y) * pixels.width + left + x) * 4 + 3] < 128) continue;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        maxY = y;
      }
    }
    return maxY < 0 ? [0, 0] : [Math.round((cellW - 1 - minX - maxX) / 2), cellH - 1 - maxY];
  });
}

// what of an uploaded NPC's type its definition (or draft) sets besides the sheet: how high it flies, how it behaves
const sharedActorTraits = (d: Pick<ActorDefinition, "elevation" | "neutral" | "wide" | "ambient">): Partial<ActorType> =>
  ({ elevation: d.elevation || undefined, wide: d.wide || undefined, ...sharedActorBehaviour(d.neutral, d.ambient) });

// A draft's size, flight height, stance and width show at once on this machine (in the editor's maps and a test run), like
// the other Asset Manager changes; without a draft, the published ones. Other players get them once published.
function applyDraftSize(id: string) {
  const type = ACTOR_TYPES[id];
  const source = drafts.find(row => row.id === id) ?? catalog.get(id)?.definition;
  if (!type || !source) return;
  if (type.height === source.worldHeight && (type.elevation ?? 0) === (source.elevation ?? 0) && !!type.neutral === !!source.neutral &&
    !!type.wide === !!source.wide && !!type.ambient === !!source.ambient) return;
  ACTOR_TYPES[id] = { ...type, ...sharedActorSize(source, type.body), ...sharedActorTraits(source) };
  notifyActorsChanged(new Set([id]), new Set([id]));
}

function install(entries: Map<string, PublishedActor>) {
  const changed = new Set<string>();
  const revised = new Set<string>();
  for (const [id, entry] of entries) {
    if (assetIsRetired({ kind: "actor", world: id.startsWith("fantasy_") ? "fantasy" : "scifi", id })) continue;
    if (entry.rev <= knownActorRevision(id)) continue;
    if (catalog.has(id)) revised.add(id);
    const d = entry.definition;
    const layout = sheetLayout(d.cols, d.roles, d.directions);
    const cell: ActorOffsets["cell"] = [d.width / layout.cols, d.height / layout.rows];
    const source = ACTOR_TYPES.robot1;
    const type: ActorType = {
      ...source, ...layout, ...sharedActorSize(d, source.body), name: d.name, sheet: id, cellAspect: cell[0] / cell[1],
      sheetFiles: { diffuse: entry.base + diffuseFileOf(d), normal: d.hasNormal ? entry.base + "normal.png" : undefined },
      loot: undefined, glow: undefined, crits: [], ...sharedActorTraits(d),
    };
    setSharedActorOffsets(id, { cell, offsets: d.offsets });
    const draft = drafts.find(row => row.id === id);
    ACTOR_TYPES[id] = draft ? { ...type, ...sharedActorSize(draft, type.body), ...sharedActorTraits(draft) } : type;
    catalog.set(id, entry);
    changed.add(id);
  }
  notifyActorsChanged(changed, revised);
}

export function notifyActorsChanged(changed: ReadonlySet<string>, revised: ReadonlySet<string>) {
  if (!changed.size) return;
  version++;
  for (const listener of listeners) listener();
  for (const listener of changeListeners) listener(changed, revised);
}

// The NPCs `npm run pull:shared` put into the release (files under public/shared-actors/<id>/).
// A network answer with another base (a newer revision) replaces them.
export const knownActorRevision = (id: string) => catalog.get(id)?.rev ?? 0;

export function installBundledActors() {
  const entries = new Map<string, PublishedActor>();
  for (const [id, { definition: raw, rev }] of Object.entries(bundledDefinitions.actor)) {
    const definition = readDefinition(raw);
    if (!definition || !/^(scifi|fantasy)_actor_[0-9a-f-]{36}$/.test(id)) continue;
    entries.set(id, { definition, rev, base: import.meta.env.BASE_URL + bundledActorFolder(id) });
  }
  if (entries.size) install(entries);
}

export async function loadSharedActors(world: WorldId, init?: RequestInit) {
  if (!sharedConfigured) return;
  const request = (loads.get(world) ?? 0) + 1;
  loads.set(world, request);
  const rows = await loadDefinitions(world, "actor", (raw, base) => {
    const definition = readDefinition(raw);
    return definition ? { definition, base, rev: definitionRevisionOf(base) } : undefined;
  }, init, undefined, knownActorRevision);
  if (!init?.signal?.aborted && loads.get(world) === request) install(rows);
}

// Just these NPCs (asset ids of one world), by their own folders: what a map references, for a guest.
export async function loadSharedActorsById(world: WorldId, ids: ReadonlySet<string>, init?: RequestInit) {
  if (!sharedConfigured || !ids.size) return;
  const rows = await loadDefinitions(world, "actor", (raw, base) => {
    const definition = readDefinition(raw);
    return definition ? { definition, base, rev: definitionRevisionOf(base) } : undefined;
  }, init, ids, knownActorRevision);
  if (!init?.signal?.aborted) install(rows);
}

subscribeAssetRetirements(() => {
  const removed = new Set<string>();
  for (const id of catalog.keys()) {
    if (!assetIsRetired({ kind: "actor", world: id.startsWith("fantasy_") ? "fantasy" : "scifi", id })) continue;
    catalog.delete(id);
    delete ACTOR_TYPES[id];
    removed.add(id);
  }
  if (!removed.size) return;
  version++;
  for (const listener of listeners) listener();
  for (const listener of changeListeners) listener(removed, removed);
});

export async function publishActor(draft: ActorDraft) {
  if (!sharedToken()) throw new Error(t("assetManager.err.signInFirst"));
  const { normal } = draft;
  const meta = actorDefinitionOf(draft);
  if (!readDefinition(meta) || !draft.diffuse) throw new Error(t("assetManager.npcSheet.invalid"));
  // The cut-out is applied first, so the stored map already has it.
  const diffuse = (await actorDiffuse(draft))!;
  const best = await encodeSmallestLossless(diffuse);
  if (best.blob.size > MAX_PNG_BYTES) throw new Error(t("assetManager.npcSheet.fileError"));
  const upload = (name: DiffuseFile, blob: Blob) => {
    const definition = readDefinition({ ...meta, diffuseFile: name })!;
    const files: { name: string; blob: Blob }[] = [{ name, blob }];
    if (normal) files.push({ name: "normal.png", blob: normal });
    return publishDefinition(draft.world, "actor", draft.id, definition, files).then(base => ({ definition, base, rev: definitionRevisionOf(base) }));
  };
  let published;
  let webpRefused = false;
  try {
    published = await upload(best.ext === "webp" ? "diffuse.webp" : "diffuse.png", best.blob);
  } catch (error) {
    // The bucket may not allow image/webp yet (supabase/shared-webp-mime.sql): publish the PNG instead.
    if (best.ext !== "webp" || !(error instanceof SharedHttpError) || ![400, 415, 422].includes(error.status)) throw error;
    const png = await encode(await decode(best.blob));
    if (png.size > MAX_PNG_BYTES) throw new Error(t("assetManager.npcSheet.fileError"));
    published = await upload("diffuse.png", png);
    webpRefused = true;
  }
  loads.set(draft.world, (loads.get(draft.world) ?? 0) + 1);
  install(new Map([[draft.id, published]]));
  await discardActorDraft(draft.id);
  return { webpRefused };
}
