import { assetIsRetired, subscribeAssetRetirements } from "./assetRetirements";
import { useSyncExternalStore } from "react";
import { ACTOR_TYPES, type ActorType } from "../game/actors";
import { applyActorStats, behaviourFields } from "../game/actorStatsApply";
import { checkActorDraftPublication, type ActorPublishIssue } from "../game/actorDraftPublish";
import { actorAttachmentAssetRefs, readActorAttachmentFields, type ActorAttachmentFields } from "../game/actorAttachmentFields";
import { defaultActorView, sheetLayout } from "../game/actorSheets";
import { ITEM_TYPES, isSharedPickupId } from "../game/items";
import {
  diffuseFileOf, readActorDefinition as readDefinition, sharedActorSize,
  type ActorDefinition, type DiffuseFile,
} from "../game/sharedActorDefinition";
import { assetInWorld, type WorldId } from "../game/worlds";
import { actorOffsets, setSharedActorOffsets, type ActorOffsets } from "../render/actorOffsets";
import { bundledDefinitions } from "../game/sharedBuiltins";
import { sharedActorBehaviour } from "../game/neutralActors";
import { impliedBehaviour } from "../game/fantasyBehaviours";
import { bundledActorFolder } from "../game/sharedContent";
import { t } from "../i18n";
import { createDraftStore } from "./draftStore";
import { createDraftUrls } from "./draftUrls";
import { draftDatabase } from "./idb";
import { applyTransparency, decode, encode, isPng, MAX_PNG_BYTES, type Transparency } from "./imageTools";
import { encodeSmallestLossless } from "./losslessImage";
import type { SheetSource } from "./sheetRepack";
import { SharedHttpError } from "./sharedAuth";
import { sharedConfigured, sharedToken } from "./sharedAuth";
import { loadDefinitions, publishDefinition } from "./sharedDefinitions";
import { definitionRevisionOf, type DefinitionHead } from "./sharedDefinitionRevisions";
import { propTextures } from "./sharedProps";
import { TEXTURE_SETS } from "../render/textureSets";
import { textureStatus } from "./textureLibrary";

export { actorGridValid, diffuseFileOf, MAX_ACTOR_COLUMNS, MAX_ACTOR_ROWS, type DiffuseFile } from "../game/sharedActorDefinition";
type Offset = ActorOffsets["offsets"][number];

export interface ActorDraft extends Omit<ActorDefinition, "hasNormal" | "hasMask"> {
  id: string;
  world: WorldId;
  diffuse: Blob | null;
  normal: Blob | null;
  mask?: Blob | null;
  transparency: Transparency;
  // the sheet before its grid was adjusted (draft only, never published)
  source?: SheetSource & { transparency: Transparency };
}

interface PublishedActor extends DefinitionHead<ActorDefinition> {
  base: string;
}

const store = createDraftStore<ActorDraft>({ db: draftDatabase("actorDrafts"), keyOf: draft => draft.id, onChange: ids => { for (const id of ids) installDraft(id); } });
let version = 0;
const catalog = new Map<string, PublishedActor>();
const loads = new Map<WorldId, number>();
const listeners = new Set<() => void>();
const changeListeners = new Set<(ids: ReadonlySet<string>, revised: ReadonlySet<string>) => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const getActorDrafts = store.get;
export const useActorDrafts = () => useSyncExternalStore(store.subscribe, getActorDrafts);
export const useSharedActorVersion = () => useSyncExternalStore(subscribe, () => version);
export function onSharedActorsChanged(listener: (ids: ReadonlySet<string>, revised: ReadonlySet<string>) => void) {
  changeListeners.add(listener);
  return () => { changeListeners.delete(listener); };
}

export const loadActorDrafts = store.load;
export async function saveActorDraft(draft: ActorDraft) {
  await loadActorDrafts();
  await store.save(draft);
}
export async function discardActorDraft(id: string) {
  await loadActorDrafts();
  await store.discard(id);
}

/** The saved drafts are laid over the published NPCs. */
export async function actorDraftsReady() {
  await loadActorDrafts().catch(() => {});
  await Promise.all(cuttingNow);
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
  const existing = store.byKey(id);
  if (existing) return existing;
  const asset = catalog.get(id);
  if (!asset) throw new Error(t("assetManager.npcSheet.loadError"));
  const read = async (file: string) => {
    const response = await fetch(asset.base + file);
    if (!response.ok) throw new Error(t("assetManager.npcSheet.loadError"));
    return response.blob();
  };
  const { hasNormal, hasMask, ...definition } = asset.definition;
  const [diffuse, normal, mask] = await Promise.all([read(diffuseFileOf(asset.definition)), hasNormal ? read("normal.png") : null,
    hasMask ? read("mask.png") : null]);
  return { ...definition, id, world, diffuse, normal, mask, transparency: alpha } satisfies ActorDraft;
}

let sizing: Promise<unknown> = Promise.resolve();
// The size, flight height or stance set from the Asset Manager's side panel: kept in the NPC's draft (made from the
// published one if there is none).
export function setActorDraftFields(id: string, world: WorldId, patch: Partial<Pick<ActorDraft, "worldHeight" | "elevation" | "neutral" | "wide" | "ambient" | "normal" | "stats"> & ActorAttachmentFields>): Promise<void> {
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

// An uploaded NPC borrows what its definition doesn't say from the code's combat robot.
const BASE_TYPE = ACTOR_TYPES.robot1;
// an uploaded NPC's type before the Asset Manager's behaviour and combat settings
// (`id` and `name`: some fight without being told to - see impliedBehaviour)
export function sharedBaseType(d: Pick<ActorDefinition, "neutral" | "ambient" | "stats"> & { id: string; name: string }): ActorType {
  return behaved({ ...BASE_TYPE, ...behaviourFields("robot1"), loot: undefined, attacksAll: undefined, ...sharedActorBehaviour(d.neutral, d.ambient) }, d.id, d);
}
function behaved(type: ActorType, id: string, d: Pick<ActorDefinition, "neutral" | "ambient" | "stats" | "name">): ActorType {
  const implied = d.ambient || d.stats?.behaviour ? undefined : impliedBehaviour(id, d.name, d.stats?.damage);
  return implied ? { ...applyActorStats(type, id, { behaviour: implied.behaviour }, { neutral: d.neutral || implied.neutral }), loot: undefined } : type;
}
export const publishedActorStats = (id: string) => catalog.get(id)?.definition.stats;
// What of an uploaded NPC's type its definition (or draft) sets besides the sheet: how high it flies, how it behaves
// and fights. Every behaviour value is laid down anew, so one taken back falls back to the default.
function sharedActorType(type: ActorType, id: string, d: Pick<ActorDefinition, "name" | "elevation" | "neutral" | "wide" | "ambient" | "stats">): ActorType {
  const plain: ActorType = {
    ...type, ...behaviourFields("robot1"), loot: undefined, attacksAll: undefined, elevation: d.elevation || undefined,
    wide: d.wide || undefined, ...sharedActorBehaviour(d.neutral, d.ambient),
  };
  // (a copied behaviour brings its own stance: the harmless default gives way to it)
  return applyActorStats(behaved(plain, id, d), id, d.stats, d);
}

function actorAttachmentsOnSheet(source: ActorAttachmentFields, grid: Pick<ActorType, "cols" | "rows">): ActorAttachmentFields {
  const { sockets, attachments, effects } = readActorAttachmentFields(source, grid);
  return { sockets, attachments, effects };
}

type SheetFiles = NonNullable<ActorType["sheetFiles"]>;
function actorTypeOf(id: string, d: ActorDefinition, sheetFiles: SheetFiles): ActorType {
  const layout = { ...sheetLayout(d.cols, d.roles, d.directions, d.sequences), oneRow: d.oneRow };
  const source = BASE_TYPE;
  const type: ActorType = {
    ...source, ...layout, ...sharedActorSize(d, source.body), name: d.name, sheet: id, cellAspect: (d.width / layout.cols) / (d.height / layout.rows),
    sheetFiles, glow: undefined, crits: [], ...actorAttachmentsOnSheet(d, layout),
  };
  return sharedActorType(type, id, d);
}
const publishedFiles = ({ base, definition: d }: PublishedActor): SheetFiles => ({
  diffuse: base + diffuseFileOf(d), normal: d.hasNormal ? base + "normal.png" : undefined, mask: d.hasMask ? base + "mask.png" : undefined,
});

// The files of the drafts on the map, as addresses.
const draftUrls = createDraftUrls();
const draftSheets = new Map<string, { diffuse: Blob; files: SheetFiles }>();
const cutting = new Map<string, number>();
const cuttingNow = new Set<Promise<void>>();

/** The NPC as this browser plays it: the published one, or its local draft laid over it (sheet and maps too). */
function compose(id: string, entry: PublishedActor) {
  const draft = store.byKey(id);
  const sheet = draft && draftSheets.get(id);
  // (a half made draft - no sheet, or one the grid does not fit - leaves the published sheet, with the fields that go with it)
  const whole = draft && sheet?.diffuse === draft.diffuse
    ? checkActorDraftPublication({ ...draft, name: draft.name.trim() || entry.definition.name }).definition : undefined;
  const d = whole ?? entry.definition;
  const type = actorTypeOf(id, d, whole ? sheet!.files : publishedFiles(entry));
  setSharedActorOffsets(id, { cell: [d.width / d.cols, d.height / d.roles.length], offsets: d.offsets });
  return draft && !whole
    ? sharedActorType({ ...type, ...sharedActorSize(draft, type.body), ...actorAttachmentsOnSheet(draft, type) }, id, draft) : type;
}

// A new NPC's draft is not on any map yet: only what is published can be placed.
function installDraft(id: string) {
  const entry = catalog.get(id);
  if (!entry) return;
  const ticket = (cutting.get(id) ?? 0) + 1;
  cutting.set(id, ticket);
  const draft = store.byKey(id);
  const apply = (diffuse?: Blob | null) => {
    if (cutting.get(id) !== ticket) return;
    if (draft?.diffuse && diffuse) {
      draftSheets.set(id, { diffuse: draft.diffuse, files: { ...draftUrls.set(id, { diffuse, normal: draft.normal, mask: draft.mask }), diffuse: draftUrls.of(diffuse) } });
    } else { draftSheets.delete(id); draftUrls.release(id); }
    const before = JSON.stringify([ACTOR_TYPES[id], actorOffsets(id)]);
    const next = compose(id, entry);
    if (JSON.stringify([next, actorOffsets(id)]) === before) return;
    ACTOR_TYPES[id] = next;
    notifyActorsChanged(new Set([id]), new Set([id]));
  };
  // (the cut-out is the draft's own until it is published: the sheet with its alpha channel needs none)
  if (!draft?.diffuse || draft.transparency.source === "alpha") apply(draft?.diffuse);
  else {
    const work = actorDiffuse(draft).then(apply, () => apply(draft.diffuse)).finally(() => { cuttingNow.delete(work); });
    cuttingNow.add(work);
  }
}

function install(entries: Map<string, PublishedActor>) {
  const changed = new Set<string>();
  const revised = new Set<string>();
  for (const [id, entry] of entries) {
    if (assetIsRetired({ kind: "actor", world: id.startsWith("fantasy_") ? "fantasy" : "scifi", id })) continue;
    if (entry.rev <= knownActorRevision(id)) continue;
    if (catalog.has(id)) revised.add(id);
    ACTOR_TYPES[id] = compose(id, entry);
    catalog.set(id, entry);
    changed.add(id);
    // (a draft loaded before the NPC it belongs to)
    if (store.byKey(id) && !draftSheets.has(id)) queueMicrotask(() => installDraft(id));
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
  const { definition: meta, issues } = checkActorDraftPublication(draft);
  if (!meta) throw new Error(actorPublishIssueText(issues[0], draft));
  const refs = actorAttachmentAssetRefs(meta.attachments);
  const textures = refs.some(ref => ref.kind === "texture") ? propTextures(draft.world) : undefined;
  for (const { kind, id } of refs) {
    const available = kind === "texture"
      ? textures?.has(id) || (Object.hasOwn(TEXTURE_SETS, id) && assetInWorld(id, draft.world) && textureStatus(id) !== "new")
      : Object.hasOwn(ITEM_TYPES, id) && (!isSharedPickupId(id) || assetInWorld(id, draft.world));
    if (!available) throw new Error(t("assetManager.npcSheet.attachmentMissingRef", { id }));
  }
  // The cut-out is applied first, so the stored map already has it.
  const diffuse = (await actorDiffuse(draft))!;
  const best = await encodeSmallestLossless(diffuse);
  if (best.blob.size > MAX_PNG_BYTES) throw new Error(t("assetManager.npcSheet.fileError"));
  const upload = (name: DiffuseFile, blob: Blob) => {
    const definition = readDefinition({ ...meta, diffuseFile: name })!;
    const files: { name: string; blob: Blob }[] = [{ name, blob }];
    if (normal) files.push({ name: "normal.png", blob: normal });
    if (draft.mask) files.push({ name: "mask.png", blob: draft.mask });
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

export function actorPublishIssueText(issue: ActorPublishIssue, draft: ActorDraft) {
  return t(`assetManager.npcSheet.publish.${issue}`, {
    w: draft.width, h: draft.height, cols: draft.cols, rows: draft.roles.length,
  });
}
