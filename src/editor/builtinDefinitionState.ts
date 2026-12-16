import rawActorFiles from "../game/builtinActorFiles.json";
import { ACTOR_TYPES } from "../game/actors";
import { actorSize } from "../game/actorSize";
import { PROP_TYPES } from "../game/props";
import { actorAppearance, applyActorAppearance, readActorAppearance, type ActorAppearance, type ActorFileRole, type ActorFiles } from "../game/builtinActorAppearance";
import { applyActorStats } from "../game/actorStatsApply";
import type { BuiltinDefinitionKind } from "../game/builtinDefinitionIndex";
import { propAppearance, applyPropAppearance, readPropAppearance, type PropAppearance } from "../game/builtinPropAppearance";
import { subscribeBuiltinIndex } from "../game/builtinIndexState";
import { builtinMediaBaseline, builtinMediaDraft, type BuiltinMediaDraft } from "../game/builtinMediaState";
import { actorOffsets, setActorTypeOffsets } from "../render/actorOffsets";
import { notifyActorsChanged } from "./sharedActors";
import { notifyPropsChanged } from "./sharedProps";
import { idb } from "./idb";
import type { SheetSource } from "./sheetRepack";

const base = import.meta.env.BASE_URL;
const repoActors = { ...ACTOR_TYPES };
const repoProps = { ...PROP_TYPES };
const repoFiles: Record<string, ActorFiles> = rawActorFiles;
const drafts = new Map<string, DefinitionDraft>();
const objectUrls = new Map<string, Partial<Record<ActorFileRole, { blob: Blob; url: string }>>>();
const installed = new Map<string, DefinitionDraft | number>();
const listeners = new Set<() => void>();
let version = 0;
let ready: Promise<void> | undefined;
let loaded = false;
const keyOf = (kind: BuiltinDefinitionKind, id: string) => kind + ":" + id;

type DraftBase = BuiltinMediaDraft & { id: string };
export type BuiltinPropDraft = DraftBase & { kind: "props"; appearance: PropAppearance };
export type BuiltinActorDraft = DraftBase & {
  kind: "actors"; appearance: ActorAppearance; sources: ActorFiles; replacements: Partial<Record<ActorFileRole, Blob>>;
  // the sheet before its grid was adjusted (draft only, never published)
  slicingSource?: SheetSource;
};
export type DefinitionDraft = BuiltinPropDraft | BuiltinActorDraft;

export const isBuiltinProp = (id: string) => Object.hasOwn(repoProps, id);
export const isBuiltinActor = (id: string) => Object.hasOwn(repoActors, id);
export const builtinActorRepo = (id: string) => repoActors[id];
export const builtinPropDraft = (id: string) => drafts.get(keyOf("props", id)) as BuiltinPropDraft | undefined;
export const builtinActorDraft = (id: string) => drafts.get(keyOf("actors", id)) as BuiltinActorDraft | undefined;
export const builtinDefinitionVersion = () => version;
export const getBuiltinDefinitionDrafts = () => [...drafts.values()];
export function subscribeBuiltinDefinitions(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function resolveActorSources(id: string, restore = false): ActorFiles {
  const state = builtinMediaBaseline("actors", id, base);
  const remote = !restore && state.entry;
  const files = remote ? remote.files : repoFiles[id] ?? { diffuse: `actors/${repoActors[id].sheet}/diffuse.png` };
  const resolve = (role: ActorFileRole, file?: string) => file ? remote ? state.url(role, file) : base + file : undefined;
  return { diffuse: resolve("diffuse", files.diffuse)!, normal: resolve("normal", files.normal), emissive: resolve("emissive", files.emissive), mask: resolve("mask", files.mask) };
}

function draftActorSources(draft: BuiltinActorDraft): ActorFiles {
  const { id, sources, replacements } = draft;
  const cached = objectUrls.get(id) ?? {};
  const resolve = (role: ActorFileRole) => {
    const before = cached[role];
    const blob = replacements[role];
    if (before && before.blob === blob) return before.url;
    if (before) URL.revokeObjectURL(before.url);
    delete cached[role];
    if (!blob) return sources[role];
    const url = URL.createObjectURL(blob);
    cached[role] = { blob, url };
    return url;
  };
  objectUrls.set(id, cached);
  return { diffuse: resolve("diffuse")!, normal: resolve("normal"), emissive: resolve("emissive"), mask: resolve("mask") };
}

export function newBuiltinPropDraft(id: string, restore = false): BuiltinPropDraft {
  const type = restore ? repoProps[id] : PROP_TYPES[id];
  return { kind: "props", id, appearance: structuredClone(propAppearance(type)), ...builtinMediaDraft("props", id, restore) };
}

export function newBuiltinActorDraft(id: string, restore = false): BuiltinActorDraft {
  const repo = repoActors[id];
  const entry = !restore && builtinMediaBaseline("actors", id, base).entry;
  const usable = entry && actorOverlay(id, entry.appearance, resolveActorSources(id));
  return {
    kind: "actors", id, ...builtinMediaDraft("actors", id, restore),
    appearance: structuredClone(usable ? entry.appearance : actorAppearance(repo, actorSize(id), actorOffsets(repo.sheet))),
    sources: resolveActorSources(id, !usable), replacements: {},
  };
}

function actorOverlay(id: string, appearance: ActorAppearance, files: ActorFiles) {
  const type = applyActorAppearance(repoActors[id], actorSize(id), appearance, files);
  return type && applyActorStats(type, id, appearance.stats, appearance);
}

function installActor(id: string) {
  const repo = repoActors[id];
  const draft = builtinActorDraft(id);
  const entry = builtinMediaBaseline("actors", id, base).entry;
  const appearance = draft?.restore ? undefined : draft?.appearance ?? entry?.appearance;
  const type = appearance && actorOverlay(id, appearance, draft ? draftActorSources(draft) : resolveActorSources(id));
  if (!draft || draft.restore) {
    for (const value of Object.values(objectUrls.get(id) ?? {})) URL.revokeObjectURL(value.url);
    objectUrls.delete(id);
  }
  if (!type || !appearance) {
    ACTOR_TYPES[id] = repo;
    return;
  }
  const normal = actorOffsets(repo.sheet)?.normal;
  // No alignment in an override means zero shifts, even if the original sheet had fixes.
  setActorTypeOffsets(type, { cell: appearance.alignment?.cell ?? [1, 1], offsets: appearance.alignment?.offsets ?? [], normal });
  ACTOR_TYPES[id] = type;
}

function installProp(id: string) {
  const repo = repoProps[id];
  const draft = builtinPropDraft(id);
  const appearance = draft?.restore ? undefined : draft?.appearance ?? builtinMediaBaseline("props", id, base).entry?.appearance;
  PROP_TYPES[id] = (appearance && applyPropAppearance(repo, appearance)) || repo;
}

function refresh(kind: BuiltinDefinitionKind, ids: string[], quiet = false) {
  const changed = new Set<string>();
  for (const id of ids) {
    const key = keyOf(kind, id);
    const draft = drafts.get(key);
    const entry = draft ?? builtinMediaBaseline(kind, id, base).entry?.rev;
    if (installed.get(key) === entry) continue;
    if (entry) installed.set(key, entry); else installed.delete(key);
    if (kind === "actors") installActor(id); else installProp(id);
    changed.add(id);
  }
  if (!changed.size) return;
  version++;
  if (kind === "actors") notifyActorsChanged(changed, changed);
  else notifyPropsChanged(changed, quiet);
  for (const listener of listeners) listener();
}

export function installBuiltinDefinitions() {
  const sync = () => {
    refresh("props", Object.keys(repoProps));
    refresh("actors", Object.keys(repoActors));
  };
  sync();
  subscribeBuiltinIndex(sync);
  void loadBuiltinDefinitionDrafts().catch(error => console.warn("[assets] Built-in definition drafts:", error));
}

export function loadBuiltinDefinitionDrafts() {
  ready ??= idb.all<DefinitionDraft & { key: string }>("builtinDefinitionDrafts").then(rows => {
    for (const row of rows) {
      if (row.kind === "props" && isBuiltinProp(row.id) && readPropAppearance(row.appearance) ||
          row.kind === "actors" && isBuiltinActor(row.id) && readActorAppearance(row.appearance)) {
        drafts.set(keyOf(row.kind, row.id), row);
      }
    }
    loaded = true;
    refresh("props", Object.keys(repoProps));
    refresh("actors", Object.keys(repoActors));
  }).catch(error => { ready = undefined; throw error; });
  return ready;
}

export async function saveBuiltinDefinitionDraft(draft: DefinitionDraft, quiet = false) {
  if (!loaded) await loadBuiltinDefinitionDrafts();
  const key = keyOf(draft.kind, draft.id);
  const before = drafts.get(key);
  drafts.set(key, draft);
  refresh(draft.kind, [draft.id], quiet);
  try { await idb.put("builtinDefinitionDrafts", { ...draft, key }); }
  catch (error) {
    if (drafts.get(key) === draft) {
      if (before) drafts.set(key, before); else drafts.delete(key);
      refresh(draft.kind, [draft.id]);
    }
    throw error;
  }
}

export async function discardBuiltinDefinitionDraft(kind: BuiltinDefinitionKind, id: string) {
  await loadBuiltinDefinitionDrafts();
  const key = keyOf(kind, id);
  await idb.del("builtinDefinitionDrafts", key);
  drafts.delete(key);
  refresh(kind, [id]);
}
